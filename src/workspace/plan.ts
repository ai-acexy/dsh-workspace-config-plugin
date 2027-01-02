import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ProfileContext } from '@deepseek-ai/dsh-app-boot'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-exec-host-policy'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import { randomUUID } from 'node:crypto'
import { planServers, readPatchFile, type Action, type PatchSnapshot } from '../config.js'
import type { ServiceStatus } from '../mcp/activation.js'
import { isMcpTool } from '../mcp/isolation.js'
import { ambiguousNamespace, eligible, hostSnapshot } from '../mcp/policy.js'
import type { ApprovedLaunch } from '../mcp/scoped-client.js'
import { PolicyError, resolveLaunch, type ProgramRule } from '../review.js'
import type { WorkspaceReview } from '../rpc.js'
import { approvalKey, fingerprint, type WorkspaceOwner } from '../trust.js'
import { matchesRoot, resolveOwner, sameOwner } from './ownership.js'
import { failure } from './result.js'
import type { AgentWorkspaceState } from './state.js'

function describeServices(plan: ReadonlyMap<string, Action>, skipped: ReadonlySet<string>, masks: ReadonlySet<string>) {
  const services = new Map<string, ServiceStatus>()
  for (const [name, action] of plan) {
    if (action === 'disable' || action === 'inactive') services.set(name, { state: 'disabled' })
  }
  for (const name of skipped) {
    const action = plan.get(name)
    const inherited = action === 'replace' || action === 'inherit' || action === 'disable'
    if (!inherited || masks.has(name)) services.set(name, { state: 'blocked' })
    else if (action === 'disable') services.set(name, { state: 'fallback', disableFailed: true })
    else services.set(name, { state: 'fallback' })
  }
  return services
}

export function planWorkspace(ctx: Context, snapshot: PatchSnapshot) {
  const host = snapshot.servers.length || snapshot.issues || snapshot.unsupported?.length
    ? ctx.mcpManager.list().filter(s => s.configured) : []
  const plan = planServers(snapshot.servers, new Set(host.map(s => s.name)))
  const names = snapshot.servers.map(server => server.name).filter(name => plan.get(name) !== 'inactive')
  return { host, plan, names, defaults: !snapshot.model && !names.length && !snapshot.issues }
}

interface Preparation {
  agent: Agent
  owner: WorkspaceOwner
  profile: ProfileContext
  entry: AgentWorkspaceState
  snapshot: PatchSnapshot
  workspace: ReturnType<typeof planWorkspace>
  programs?: ProgramRule[]
  signal: AbortSignal
  isCurrent(): boolean
}

// Resolve and recheck without starting any process or persisting a decision.
export async function prepareLaunches(ctx: Context, options: Preparation) {
  const { agent, owner, profile, entry, snapshot, programs, signal, isCurrent } = options
  const { host, plan, names } = options.workspace
  const tracked = [...snapshot.servers, ...(snapshot.unsupported ?? []).map(name => ({ name, enabled: false as const }))]
  const hostUnchanged = tracked.length ? hostSnapshot(host, tracked) : undefined
  // Ignore our own changing MCP definitions, but bind consent to the Host tool surface.
  const policyKey = () => fingerprint({
    version: 1, runtime: profile.runtimeVersion, bundles: profile.startedBundles,
    preset: ctx.agentPresets.composedPreset(agent.ctx),
    modules: ctx.agentPresets.inspectCompositions(agent.ctx),
    tools: ctx.tools.getAll(agent).map(tool => tool.name).filter(name => !isMcpTool(name)).sort(),
    execution: agent.ctx.get('execHostPolicy')?.currentHost(agent.session).kind ?? 'local-default',
    rules: programs,
  })
  const policy = policyKey()
  const valid = () => {
    if (!isCurrent()) return false
    const latest = resolveOwner(ctx, agent)
    const execution = agent.ctx.get('execHostPolicy')
    return sameOwner(latest, owner) &&
      matchesRoot(agent.session.header.cwd, owner.root) && (!execution || execution.currentHost(agent.session).kind === 'local') &&
      ctx.agentPresets.composedPreset(agent.ctx) === 'standard' && policyKey() === policy &&
      (!hostUnchanged || hostUnchanged(ctx.mcpManager.list())) && snapshot.unchanged()
  }
  if (!valid() || signal.aborted) return failure('Workspace policy or ownership unavailable.')
  // Quarantine ambiguous names before resolving executable paths or asking
  // for consent. Keep the full Host eligibility checks on the remaining plan.
  const ambiguous = new Set(names.filter(name => ambiguousNamespace(name, host)))
  const enabled = snapshot.servers.filter(server => server.enabled).filter(server => !ambiguous.has(server.name))
  const offline = new Set(host.filter(item => item.status.state !== 'connected').map(item => item.name))
  const resolve = async (server: typeof enabled[number], index: number) => {
    try {
      if (offline.has(server.name)) throw new PolicyError('Host server unavailable')
      return await resolveLaunch(owner.root, server, programs, profile)
    } catch (error) {
      const reason = error instanceof PolicyError ? 'blocked by Host policy: ' + error.message : 'executable unavailable'
      return { blocked: server.name, issue: 'MCP ' + (index + 1) + ' (' + server.name + ') ' + reason }
    }
  }
  const results = await Promise.all(enabled.map(resolve))
  const launches = results.filter(item => 'executable' in item)
  const blocked = results.filter(item => 'blocked' in item)
  const issues = [...(snapshot.issues ?? []), ...blocked.map(item => item.issue),
    ...[...ambiguous].map(name => 'mcp.' + name + ': ambiguous tool namespace' +
      (plan.get(name) === 'disable' ? ', disable not applied' : ''))]
  const skipped = new Set([...ambiguous, ...blocked.map(item => item.blocked), ...(snapshot.unsupported ?? [])])
  // Keep earlier masks on a failed replacement. Never start a skipped command.
  const applied = names.filter(name => !skipped.has(name) || entry.active?.names.has(name) ||
    (offline.has(name) && !ambiguous.has(name)))
  for (const name of snapshot.unsupported ?? []) {
    if (entry.active?.names.has(name)) applied.push(name)
  }
  const launching = new Set(launches.map(launch => launch.name))
  const permitted = (targets: string[]) => eligible(ctx, agent, targets, launching)
  if (!entry.active && !permitted(applied)) return failure('Ambiguous or restricted tool namespace. Nothing started.')
  const positions = new Map(enabled.map((server, index) => [server.name, index]))
  // Rehash the file at every boundary. Only resolve the programs about to start
  // between full plan checks. The synchronous guard still covers all identities.
  const recheck = async (targets?: readonly ApprovedLaunch[]) => {
    if (!valid() || (!entry.active && !permitted(applied)) ||
        (await readPatchFile(owner.root))?.identity.revision !== snapshot.revision) return false
    if (!targets) return JSON.stringify(await Promise.all(enabled.map(resolve))) === JSON.stringify(results)
    const matches = await Promise.all(targets.map(async launch => {
      const index = positions.get(launch.name)
      return index !== undefined && results[index] === launch &&
        JSON.stringify(await resolve(enabled[index]!, index)) === JSON.stringify(launch)
    }))
    return matches.every(Boolean)
  }
  if (!await recheck() || signal.aborted) return failure('Workspace changed. Nothing started.')
  const effectivePlan = ambiguous.size ? new Map([...plan].filter(([name]) => !ambiguous.has(name))) : plan
  const key = launches.length ? approvalKey(owner, profile.name, effectivePlan, launches) : undefined

  const services = describeServices(plan, skipped, new Set(applied))
  function describeReview(reviewKey: string) {
    const items: WorkspaceReview['items'] = launches.map(launch => {
      services.set(launch.name, { state: 'pending' })
      const server = enabled[positions.get(launch.name)!]!
      return {
        name: launch.name, action: plan.get(launch.name) === 'replace' ? 'replace' : 'add',
        command: server.command, executable: launch.executable, args: [...launch.args],
        envNames: Object.keys(launch.env ?? {}).sort(),
      }
    })
    const deferred = entry.review?.key === reviewKey && entry.review.prompt.deferred
    return { key: reviewKey, prompt: { id: randomUUID(), root: owner.root, items, deferred } }
  }

  return { key, launches, launching, applied, issues, services, describeReview, valid, recheck, permitted }
}
