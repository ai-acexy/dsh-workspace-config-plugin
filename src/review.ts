import { constants, lstatSync, realpathSync, type Stats } from 'node:fs'
import { access, lstat, realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { ProjectServer } from './config.js'
import type { ApprovedLaunch } from './scoped-client.js'

// Declared only by the Host. Rules authorize an exact argument vector, never a prefix.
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
  script?: { path: string, identity: string }
}

export class PolicyError extends Error {}

const restrictedLauncher = /^(?:sh|zsh|bash|dash|fish|env|cmd|powershell|pwsh|node|deno|bun|ruby|perl|python[\d.]*|npm|npx|pnpm|yarn|uvx?|pip[\d.]*|curl|wget|sudo)$/i
const reservedEnv = /^(?:(?:PATH|HOME|SHELL|ENV|BASH_ENV|IFS|CDPATH|PWD|TMPDIR|COMSPEC|PATHEXT|ZDOTDIR|SSH_AUTH_SOCK)$|DSH_|ELECTRON_|NODE_|NPM_|NPX_|LD_|DYLD_|PYTHON|RUBY|PERL|GIT_|SSH_|BASH_FUNC_)/i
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
    if (target && (packaged ? /^[\w][\w.-]*$/.test(target) && !restrictedLauncher.test(target) : packageSpec.test(target))) return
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
      [launch.npx, launch.script].every(file => !file || (realpathSync(file.path) === file.path &&
        identity(lstatSync(file.path)) === file.identity))
  } catch {
    return false
  }
}

async function discover(root: string, command: string, home: string, electron: boolean) {
  // Never search a project-influenced PATH. Only npm's npx link is handled below.
  for (const directory of [join(home, 'bin'), ...(command === 'npx' && !electron ? [dirname(process.execPath)] : []),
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
  profile?: { name: string, home: string }): Promise<LaunchPlan> {
  if (!server.enabled) throw new PolicyError('No trusted Host rule')
  const npx = server.command === 'npx'
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(server.command)) throw new PolicyError('No trusted Host rule')
  if (server.args.some(arg => sensitiveArgument.test(arg))) throw new PolicyError('Sensitive argument rejected')
  if (Object.keys(server.env ?? {}).some(key => reservedEnv.test(key))) throw new PolicyError('Reserved env name')
  const first = server.args[0] ?? ''
  let script: LaunchPlan['script']
  if (npx) validateNpx(server.args)
  else if (server.command === 'uvx') {
    if (!/^[A-Za-z0-9_][\w.-]*(?:@[\w.+-]+)?$/.test(first)) throw new PolicyError('Expected a uvx package')
  } else if (server.command === 'node' || /^python(?:3(?:\.\d+)?)?$/.test(server.command)) {
    // A local entry file is reviewable. Never accept inline code or interpreter switches.
    const extension = server.command === 'node' ? /\.[cm]?js$/ : /\.py$/
    if (first.startsWith('-') || !extension.test(first)) throw new PolicyError('No trusted Host rule')
    const path = resolve(root, first)
    if (!path.startsWith(root + sep) || await realpath(path) !== path) throw new PolicyError('Unsafe script path')
    const stat = await lstat(path)
    if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o022) ||
        (stat.uid !== 0 && stat.uid !== process.getuid?.())) throw new PolicyError('Unsafe entry script')
    script = { path, identity: identity(stat) }
  } else if (restrictedLauncher.test(server.command)) throw new PolicyError('No trusted Host rule')
  // An explicit allowlist, even an empty one, always disables automatic discovery.
  const electron = profile?.name === 'desktop' || !!process.versions.electron
  const requested = rules === undefined && profile ? await discover(root, server.command, profile.home, electron)
    : matchRule(root, server, rules ?? [])
  const target = await realpath(requested)
  const targetId = await checkFile(root, target)
  // Electron's executable can open a GUI. Pin npm's CLI and the Node installed beside npx instead.
  const cli = npx && target.endsWith('/node_modules/npm/bin/npx-cli.js')
  if (target !== requested && !cli) throw new PolicyError('Unsafe executable path')
  let executable = cli ? process.execPath : target
  if (cli && electron) {
    executable = await realpath(join(dirname(requested), 'node')).catch(() => {
      throw new PolicyError('Node unavailable beside npx')
    })
    if (basename(executable) !== 'node' || executable === process.execPath) throw new PolicyError('Unsafe Node path')
  }
  return {
    name: server.name, executable, root, script,
    args: cli ? [target, ...server.args] : script ? [script.path, ...server.args.slice(1)] : [...server.args],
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
