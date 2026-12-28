import { randomUUID } from 'node:crypto'
import { constants, lstatSync, realpathSync, type Stats } from 'node:fs'
import { access, lstat, realpath } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, sep } from 'node:path'
import { createInterface } from 'node:readline/promises'
import type { ProjectServer } from './config.js'
import type { WorkspaceOwner } from './trust.js'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'
import type { ApprovedLaunch } from './scoped-client.js'

// Declared only by the Web Host. Rules authorize an exact argument vector, never a prefix.
export interface ProgramRule {
  root: string
  server: string
  executable: string
  args: string[]
  preset: 'standard'
  allowAgentTools: true
}

export interface LaunchPlan extends ApprovedLaunch {
  identity: string
}

const unsafeCommand = /^(?:sh|zsh|bash|dash|fish|env|cmd|powershell|pwsh|node|deno|bun|ruby|perl|python[\d.]*|npm|npx|pnpm|yarn|uvx?|pip[\d.]*|curl|wget|sudo)$/i
const sensitiveArgument = /(?:^|[-_?&\s])(?:api[-_]?key|password|secret|token|authorization|bearer)(?:$|[\s=:])|:\/\/[^/\s]+@/i

function identity(stat: Stats) {
  return [stat.dev, stat.ino, stat.ctimeMs, stat.size].join(':')
}

export function unchanged(launch: LaunchPlan): boolean {
  try {
    return realpathSync(launch.executable) === launch.executable &&
      identity(lstatSync(launch.executable)) === launch.identity
  } catch {
    return false
  }
}

async function discover(root: string, command: string, home: string) {
  // Never use a project-influenced PATH or follow a launcher symlink.
  for (const directory of [join(home, 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin']) {
    const path = join(directory, command)
    if (!relative(root, path).startsWith('..' + sep)) continue
    try {
      await lstat(path)
      return path
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  throw new Error('Program unavailable')
}

export async function resolveLaunch(root: string, server: ProjectServer, rules: readonly ProgramRule[] | undefined,
  home?: string): Promise<LaunchPlan> {
  if (!server.enabled || unsafeCommand.test(server.command) || server.args.some(arg => sensitiveArgument.test(arg)) ||
      !/^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(server.command)) throw new Error('No trusted Host rule')
  // An explicit allowlist, even an empty one, always disables automatic discovery.
  const requested = rules === undefined && home ? await discover(root, server.command, home)
    : matchRule(root, server, rules ?? [])
  const executable = await realpath(requested)
  const path = relative(root, executable)
  if (executable !== requested || !path.startsWith('..' + sep)) throw new Error('Unsafe executable path')
  const stat = await lstat(executable)
  if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o022) ||
      (stat.uid !== 0 && stat.uid !== process.getuid?.())) throw new Error('Unsafe executable')
  await access(executable, constants.X_OK)
  return { name: server.name, executable, root, args: [...server.args], timeouts: server.timeouts, identity: identity(stat) }
}

function matchRule(root: string, server: ProjectServer, rules: readonly ProgramRule[]): string {
  const matches = rules.filter(rule => rule.root === root && rule.preset === 'standard' && rule.allowAgentTools === true &&
    rule.server === server.name && basename(rule.executable) === server.command &&
    JSON.stringify(rule.args) === JSON.stringify(server.args))
  const rule = matches[0]
  if (matches.length !== 1 || !rule || !isAbsolute(rule.executable)) throw new Error('No trusted Host rule')
  return rule.executable
}

let reviewing = false

// A model, slash-command sender or automated question answerer cannot provide terminal input.
export async function confirmLaunch(owner: WorkspaceOwner, launches: LaunchPlan[],
  changes: string[], signal: AbortSignal, input = process.stdin, output = process.stdout,
  model?: ModelSelection): Promise<boolean> {
  if (reviewing || signal.aborted || !input.isTTY || !output.isTTY) return false
  const details = JSON.stringify({
    workspace: owner.id, environment: owner.environment, root: owner.root, patch: '.dsh/cordis.patch.yml', model, changes,
    programs: launches.map(({ name, executable, args, root, timeouts }) => ({ name, executable, args, cwd: root, timeouts })),
  }, null, 2)
  if (details.length > 4096 || /[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(details)) return false
  const challenge = randomUUID().slice(0, 8)
  const terminal = createInterface({ input, output })
  const interrupted = new AbortController()
  terminal.once('SIGINT', () => interrupted.abort())
  terminal.once('close', () => interrupted.abort())
  reviewing = true
  try {
    const prompt = [
      '', 'Trust this workspace plan for current and future standard Agents?', details,
      ...(model ? [
        'New conversations may send messages and tool results to this provider. Check the model and possible costs.',
        'Existing session selections are retained, including after revocation.',
      ] : []),
      'Trust persists across Web restarts.',
      'Use /workspace-config revoke in this workspace to withdraw trust for all its Agents.',
      ...(launches.length ? [
        'Approve only if Host policy permits these Agent-local tools.',
        'Programs publish Agent tools, resources and instructions. No explicit environment variables are added.',
        'They inherit a filtered Host environment and may access files and the network outside the Agent sandbox.',
      ] : []),
      'Type ' + challenge + ' to authorize this plan within 90 seconds. Anything else denies it: ',
    ].join('\n')
    const timeout = AbortSignal.timeout(90000)
    const cancellation = AbortSignal.any([signal, interrupted.signal, timeout])
    const answer = await terminal.question(prompt, { signal: cancellation })
    return answer === challenge && !signal.aborted
  } catch {
    return false
  } finally {
    terminal.close()
    reviewing = false
  }
}
