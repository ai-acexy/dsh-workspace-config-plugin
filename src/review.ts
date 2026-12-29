import { constants, lstatSync, realpathSync, type Stats } from 'node:fs'
import { access, lstat, realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path'
import type { ProjectServer } from './config.js'
import type { ApprovedLaunch } from './scoped-client.js'

// Declared only by the Web Host. Rules authorize an exact argument vector, never a prefix.
export interface ProgramRule {
  root: string
  server: string
  executable: string
  args: string[]
  envNames?: string[]
  preset: 'standard'
  allowAgentTools: true
}

export interface LaunchPlan extends ApprovedLaunch {
  identity: string
  npx?: { path: string, identity: string }
}

export class PolicyError extends Error {}

const unsafeCommand = /^(?:sh|zsh|bash|dash|fish|env|cmd|powershell|pwsh|node|deno|bun|ruby|perl|python[\d.]*|npm|npx|pnpm|yarn|uvx?|pip[\d.]*|curl|wget|sudo)$/i
const reservedEnv = /^(?:(?:PATH|HOME|SHELL|ENV|BASH_ENV|IFS|CDPATH|PWD|TMPDIR|COMSPEC|PATHEXT|ZDOTDIR|SSH_AUTH_SOCK)$|DSH_|NODE_|NPM_|NPX_|LD_|DYLD_|PYTHON|RUBY|PERL|GIT_|SSH_|BASH_FUNC_)/i
const packageSpec = /^(?:(?:@[\w.-]+\/)?\w[\w.-]*(?:@[\w.+~-]+)?|github:[\w.-]+\/[\w.-]+(?:#[\w./-]+)?)$/

// Accept a package invocation, never a shell string or arbitrary npm configuration.
function validateNpx(args: string[]) {
  let index = 0
  let packaged = false
  while (index < args.length) {
    const arg = args[index++]!
    if (['--yes', '-y', '--offline', '--prefer-offline', '--quiet', '--silent', '--ignore-scripts'].includes(arg)) continue
    if (/^--allow-(?:git|scripts)(?:=[\w@*.,:/#~+-]+)?$/.test(arg)) continue
    if (arg === '--package' || arg === '-p' || arg.startsWith('--package=')) {
      if (!packageSpec.test(arg.startsWith('--package=') ? arg.slice(10) : args[index++] ?? '')) break
      packaged = true
      continue
    }
    const target = arg === '--' ? args[index++] : arg
    if (target && (packaged ? /^[\w][\w.-]*$/.test(target) && !unsafeCommand.test(target) : packageSpec.test(target))) return
    break
  }
  throw new PolicyError('Unsupported npx package or options')
}
const sensitiveArgument = /(?:^|[-_?&\s])(?:api[-_]?key|password|secret|token|authorization|bearer)(?:$|[\s=:])|:\/\/[^/\s]+@/i

function identity(stat: Stats) {
  return [stat.dev, stat.ino, stat.ctimeMs, stat.size].join(':')
}

export function unchanged(launch: LaunchPlan): boolean {
  try {
    return realpathSync(launch.executable) === launch.executable &&
      identity(lstatSync(launch.executable)) === launch.identity &&
      (!launch.npx || (realpathSync(launch.npx.path) === launch.npx.path &&
        identity(lstatSync(launch.npx.path)) === launch.npx.identity))
  } catch {
    return false
  }
}

async function discover(root: string, command: string, home: string) {
  // Never search a project-influenced PATH. Only npm's npx link is handled below.
  for (const directory of [join(home, 'bin'), ...(command === 'npx' ? [dirname(process.execPath)] : []),
    '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']) {
    const path = join(directory, command)
    if (!relative(root, path).startsWith('..' + sep)) continue
    try {
      await lstat(path)
      return path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  throw new PolicyError('Program not found in trusted Host directories')
}

async function checkFile(root: string, path: string) {
  if (!relative(root, path).startsWith('..' + sep) || await realpath(path) !== path) {
    throw new PolicyError('Unsafe executable path')
  }
  const stat = await lstat(path)
  if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o022) ||
      (stat.uid !== 0 && stat.uid !== process.getuid?.())) throw new PolicyError('Unsafe executable')
  await access(path, constants.X_OK)
  return identity(stat)
}

export async function resolveLaunch(root: string, server: ProjectServer, rules: readonly ProgramRule[] | undefined,
  home?: string): Promise<LaunchPlan> {
  if (!server.enabled) throw new PolicyError('No trusted Host rule')
  const npx = server.command === 'npx'
  if ((!npx && unsafeCommand.test(server.command)) ||
      !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(server.command)) throw new PolicyError('No trusted Host rule')
  if (server.args.some(arg => sensitiveArgument.test(arg))) throw new PolicyError('Sensitive argument rejected')
  if (Object.keys(server.env ?? {}).some(key => reservedEnv.test(key))) throw new PolicyError('Reserved env name')
  if (npx) validateNpx(server.args)
  // An explicit allowlist, even an empty one, always disables automatic discovery.
  const requested = rules === undefined && home ? await discover(root, server.command, home)
    : matchRule(root, server, rules ?? [])
  const target = await realpath(requested)
  const targetId = await checkFile(root, target)
  // npm normally installs npx as a symlink. Pin its CLI and run it with the Host's own Node.
  const cli = npx && target.endsWith('/node_modules/npm/bin/npx-cli.js')
  if (target !== requested && !cli) throw new PolicyError('Unsafe executable path')
  const executable = cli ? process.execPath : target
  return {
    name: server.name, executable, root, args: cli ? [target, ...server.args] : [...server.args],
    env: server.env, timeouts: server.timeouts, identity: cli ? await checkFile(root, executable) : targetId,
    npx: npx ? { path: target, identity: targetId } : undefined,
  }
}

function matchRule(root: string, server: Extract<ProjectServer, { enabled: true }>, rules: readonly ProgramRule[]): string {
  const matches = rules.filter(rule => rule.root === root && rule.preset === 'standard' && rule.allowAgentTools === true &&
    rule.server === server.name && basename(rule.executable) === server.command &&
    JSON.stringify(rule.args) === JSON.stringify(server.args) &&
    JSON.stringify([...(rule.envNames ?? [])].sort()) === JSON.stringify(Object.keys(server.env ?? {}).sort()))
  const rule = matches[0]
  if (matches.length !== 1 || !rule || !isAbsolute(rule.executable)) throw new PolicyError('No trusted Host rule')
  return rule.executable
}
