import { constants, statSync, type Stats } from 'node:fs'
import { access, realpath, stat } from 'node:fs/promises'
import { basename, delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { ProjectServer } from './config.js'
import type { ApprovedLaunch } from './mcp/scoped-client.js'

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

function identity(stat: Stats) {
  return [stat.dev, stat.ino, stat.ctimeMs, stat.size].join(':')
}

export function unchanged(plan: LaunchPlan | readonly LaunchPlan[]): boolean {
  // Several servers can use the same runtime or script. Share one stat per
  // path in this synchronous check only, never across calls or async work.
  const seen = new Map<string, string>()
  function matches(path: string, expected: string) {
    if (!seen.has(path)) seen.set(path, identity(statSync(path)))
    return seen.get(path) === expected
  }
  try {
    const launches = 'executable' in plan ? [plan] : plan
    return launches.every(launch => matches(launch.executable, launch.identity) &&
      [launch.npx, launch.script].every(file => !file || matches(file.path, file.identity)))
  } catch {
    return false
  }
}

type Server = Extract<ProjectServer, { enabled: true }>

async function discover(root: string, server: Server, home: string, desktop: boolean) {
  const { command, env } = server
  if (command.includes(sep)) return resolve(root, command)
  // An explicit child PATH takes precedence, including paths relative to its cwd.
  const directories = env?.PATH !== undefined ? env.PATH.split(delimiter) : [
    join(home, 'bin'), ...(process.env.PATH ?? '').split(delimiter).filter(isAbsolute),
    ...(!desktop && command === 'npx' ? [dirname(process.execPath)] : []),
    '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin',
  ]
  for (const directory of new Set(directories)) {
    const path = resolve(root, directory, command)
    try {
      await access(path, constants.X_OK)
      if ((await stat(path)).isFile()) return path
    } catch {
      // Continue searching as a normal PATH lookup would.
    }
  }
  throw new Error('Program not found')
}

// Track a direct script when present. Options, modules and inline code belong to the runtime.
async function entryFile(root: string, server: Server) {
  const [first] = server.args
  if (!first || first.startsWith('-') || !/^(?:node|python[\d.]*)$/.test(basename(server.command))) return
  const path = resolve(root, first)
  const file = await stat(path).catch(() => undefined)
  if (file?.isFile()) return { path, identity: identity(file) }
}

export async function resolveLaunch(root: string, server: ProjectServer, rules: readonly ProgramRule[] | undefined,
  profile?: { name: string, home: string }): Promise<LaunchPlan> {
  if (!server.enabled) throw new PolicyError('No trusted Host rule')
  const desktop = profile?.name === 'desktop' || !!process.versions.electron
  // Even an empty Host allowlist disables discovery.
  const requested = rules === undefined && profile ? await discover(root, server, profile.home, desktop)
    : matchRule(root, server, rules ?? [])
  const target = await realpath(requested)
  const file = await stat(target)
  if (!file.isFile()) throw new Error('Expected an executable file')
  await access(target, constants.X_OK)
  const npx = basename(requested) === 'npx'
  const cli = npx && target.endsWith('/node_modules/npm/bin/npx-cli.js')
  if (rules && (!relative(root, target).startsWith('..' + sep) || (target !== requested && !cli) ||
      file.nlink !== 1 || (file.mode & 0o022) || (file.uid !== 0 && file.uid !== process.getuid?.()))) {
    throw new PolicyError('Unsafe Host executable')
  }
  // Keep npm's npx usable on Desktop without invoking Electron as a Node runtime.
  let executable = requested
  const args = [...server.args]
  if (cli && server.env?.PATH === undefined) {
    const node = desktop ? await realpath(join(dirname(requested), 'node')).catch(() => undefined) : process.execPath
    if (node && (!desktop || node !== process.execPath)) {
      executable = node
      args.unshift(target)
    }
  }
  return {
    name: server.name, executable, root, script: await entryFile(root, server),
    args, env: server.env, timeouts: server.timeouts,
    identity: executable === requested ? identity(file) : identity(await stat(executable)),
    npx: npx ? { path: target, identity: identity(file) } : undefined,
  }
}

function matchRule(root: string, server: Server, rules: readonly ProgramRule[]): string {
  const matches = rules.filter(rule => rule.root === root && rule.preset === 'standard' && rule.allowAgentTools === true &&
    rule.server === server.name && (basename(rule.executable) === server.command || rule.executable === server.command) &&
    JSON.stringify(rule.args) === JSON.stringify(server.args) &&
    JSON.stringify([...(rule.envNames ?? [])].sort()) === JSON.stringify(Object.keys(server.env ?? {}).sort()))
  const rule = matches[0]
  if (matches.length !== 1 || !rule || !isAbsolute(rule.executable)) throw new PolicyError('No trusted Host rule')
  return rule.executable
}
