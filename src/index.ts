import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-exec-host-policy'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import type {} from '@deepseek-ai/dsh-storage-domain'
import type {} from '@deepseek-ai/dsh-workspace'
import { realpathSync } from 'node:fs'
import { realpath } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { isAbsolute, join } from 'node:path'
import { PatchError, planServers, readPatchFile, readSnapshot, type Action, type PatchIdentity } from './config.js'
import { applyingWorkspaceModel } from './model.js'
import { saveWorkspaceModel } from './model-sync.js'
import { activate, formatServices, type ActiveWorkspace, type ServiceStatus } from './activation.js'
import { isMcpTool } from './isolation.js'
import { ambiguousNamespace, eligible, hostSnapshot } from './policy.js'
import { registerWorkspaceRpc, type Operation, type WorkspacePreview, type WorkspaceReview } from './rpc.js'
import { PolicyError, resolveLaunch, unchanged, type ProgramRule } from './review.js'
import type { ApprovedLaunch } from './scoped-client.js'
import { approvalKey, fingerprint, TrustStore, type WorkspaceOwner } from './trust.js'
import { ThemeSchedule } from './them/index.js'

export const name = 'workspace-config'
export const inject = [
  'agents', 'workspaceRegistry', 'mcpManager', 'commands', 'tools', 'systemPrompt', 'agentPresets',
  'llm', 'sessionProjections',
]

export interface Config {
  debug?: boolean
  syncModel?: boolean
  programs?: ProgramRule[]
}

interface Inspection {
  kind: 'ineligible' | 'pending-attachment' | 'root-mismatch' | 'host-home' | 'remote' |
    'stale' | 'revoked' | 'defaults' | 'plan-only' | 'inspection-failed'
  text: string
}

function inspection(kind: Inspection['kind'], detail = ''): Inspection {
  return { kind, text: kind + detail }
}

interface Observation {
  id: number
  pending?: Promise<void>
  preparing?: Promise<void>
  dirty: boolean
  state?: Inspection
  active?: ActiveWorkspace
  snapshot?: PatchIdentity
  once?: string
  review?: { key: string, prompt: WorkspaceReview }
  saveError?: string
  workspace?: string
  task?: Promise<OperationResult>
  outcome?: string
  operation?: AbortController
  detach?: () => void
  commands?: Context['commands']
  menu?: { signature: string, dispose: () => void }
}

type OperationResult = { kind: 'success' | 'error', text: string }

function failure(text: string): OperationResult {
  return { kind: 'error', text }
}

interface WorkspaceOperation {
  action?: 'auto' | 'enable' | 'reload' | 'retry' | 'once' | 'always'
  reviewId?: string
  signal?: AbortSignal
  target?: string
  reserved?: AbortSignal
}

function summarize(actions: Iterable<Action>): string {
  const counts = { inherit: 0, replace: 0, disable: 0, add: 0, inactive: 0 }
  for (const action of actions) counts[action]++
  return Object.entries(counts).map(([action, count]) => action + '=' + count).join(' ')
}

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

function planInspection(plan: ReadonlyMap<string, Action>, model: boolean) {
  return inspection('plan-only', ' ' + summarize(plan.values()) + (model ? ' model=requested' : ''))
}

function inspectionError(error: unknown) {
  return inspection('inspection-failed', ': ' + (error instanceof PatchError ? error.message : 'Workspace file or state unavailable'))
}

// A session can keep the path used to open the workspace after the registry canonicalizes it.
function matchesRoot(cwd: string | undefined, root: string) {
  if (!cwd || !isAbsolute(cwd)) return false
  if (cwd === root) return true
  try {
    return realpathSync(cwd) === root
  } catch {
    return false
  }
}

export function apply(ctx: Context, config: Config = {}): void {
  // Desktop uses the same Web client and services, with its own Host profile.
  const profile = ctx.get('profileContext')
  const supported = profile?.name === 'web' || profile?.name === 'desktop'
  const live = new Map<Agent, Observation>()
  const saves = new Map<string, Promise<void>>()
  let nextId = 0
  let sequence = 0
  let stopping = false
  const themes = supported && profile.dir ? new ThemeSchedule(profile.dir, () => {
    if (stopping) return
    for (const [agent, entry] of live) refreshMenu(agent, entry)
  }) : undefined

  function workspaceHint() {
    const action = themes?.action()
    return action ? '[reload | ' + action + ']' : '[reload]'
  }

  function trace(event: string, id = 0) {
    if (config.debug === true) console.info(`workspace-config seq=${++sequence} agent=${id} ${event}`)
  }

  function current(agent: Agent, entry: Observation) {
    return !stopping && live.get(agent) === entry && ctx.agents.get(agent.session.id) === agent
  }

  function panelOwner(agent: Agent, entry: Observation) {
    const configured = entry.active || entry.state?.kind === 'plan-only' || entry.outcome === 'revoked' ||
      entry.state?.kind === 'revoked'
    if (!configured && (!supported || entry.state?.kind !== 'inspection-failed')) return
    const owner = resolveOwner(agent)
    if (!owner || (entry.workspace && entry.workspace !== owner.id)) return
    if (configured) return owner
    // An invalid edit must not remove the only way to resume a paused workspace.
    if (matchesRoot(agent.session.header.cwd, owner.root)) {
      try {
        if (storeFor(owner).read() === 'revoked') return owner
      } catch {
        // Never offer a control for an unverified record.
      }
    }
  }

  function preview(agent: Agent): WorkspacePreview | undefined {
    const entry = live.get(agent)
    if (!entry || !current(agent, entry)) return
    const view = entry.active?.view()
    const status = view?.summary ?? entry.outcome ?? entry.state?.text ?? 'checking'
    const detail = view?.phase === 'suspended' && entry.state?.kind === 'inspection-failed'
      ? ' ' + entry.state.text : ''
    const owner = panelOwner(agent, entry)
    // A failed resume attempt must not switch the button while the workspace is still paused.
    const paused = owner && !entry.active ? storeFor(owner).read() === 'revoked' : false
    const phase = paused ? 'paused' : view?.phase ?? (entry.task ? 'starting' : 'blocked')
    return {
      workspaceId: owner?.id,
      theme: owner ? themes?.panel() : undefined,
      paused,
      summary: status + detail + (entry.saveError ? '. ' + entry.saveError : ''),
      phase,
      starting: phase === 'starting',
      inspectionFailed: entry.state?.kind === 'inspection-failed',
      saveFailed: !!entry.saveError,
      modelUnavailable: view?.modelUnavailable,
      review: owner && phase === 'pending' ? entry.review?.prompt : undefined,
      services: view?.services ?? [],
    }
  }

  async function operate(agent: Agent, workspaceId: string, action: Operation,
    signal: AbortSignal, target?: string, reviewId?: string) {
    const entry = live.get(agent)
    if (!entry) return 'Agent unavailable.'
    // A pause must be able to cancel the very maintenance task preparing this session.
    if (action !== 'disable') await entry.preparing
    if (reviewId) await entry.task
    const owner = panelOwner(agent, entry)
    const { header } = agent.session
    if (signal.aborted || !current(agent, entry) || !owner || owner.id !== workspaceId ||
        header.origin || header.delegationDepth || !matchesRoot(header.cwd, owner.root)) return 'Workspace unavailable.'
    if (action === 'disable') {
      await withdraw(agent)
      return 'revoked'
    }
    if (action === 'once' || action === 'always' || action === 'later') {
      // A delayed click must never authorize a different Agent or a replaced prompt.
      if (!entry.review || reviewId !== entry.review.prompt.id || !entry.active?.valid()) {
        schedule(agent)
        return 'Workspace changed. Review again.'
      }
      if (action === 'later') {
        entry.review.prompt = { ...entry.review.prompt, id: randomUUID(), deferred: true }
        refreshMenu(agent, entry)
        return 'deferred'
      }
    }
    return (await start(agent, entry, { action, signal, target, reviewId })).text
  }

  if (supported) registerWorkspaceRpc(ctx, { preview, operate })

  // A scoped registration invalidates Web's command catalog without exposing the report in the menu.
  function refreshMenu(agent: Agent, entry: Observation) {
    if (!entry.commands || !current(agent, entry)) return
    const signature = JSON.stringify([workspaceHint(), preview(agent)])
    if (entry.menu?.signature === signature) return
    try {
      entry.menu?.dispose()
      entry.menu = undefined
      const dispose = entry.commands.register({ ...command, input: { hint: workspaceHint() } })
      entry.menu = { signature, dispose }
    } catch {
      trace('menu-unavailable', entry.id)
      ctx.logger.warn('Workspace command preview unavailable.')
    }
  }

  function resolveOwner(agent: Agent) {
    const registry = ctx.workspaceRegistry
    const workspace = registry.resolveBySession(agent.session.id)
    if (!workspace) return
    const environment = workspace.defaultEnvironmentId
    return { id: workspace.id, environment, root: registry.environments.mainDirectory(environment) }
  }

  async function release(entry: Observation) {
    entry.operation?.abort()
    entry.review = undefined
    entry.once = undefined
    const state = entry.active
    if (!state) return
    await state.stop()
    if (entry.active === state) {
      entry.active = undefined
      entry.snapshot = undefined
      trace('released', entry.id)
    }
  }

  function storeFor(owner: WorkspaceOwner) {
    if (!supported || !profile.dir) throw new Error('Workspace profile unavailable')
    return new TrustStore(profile.dir, owner)
  }

  ctx.on('session/event', (session, event) => {
    if (event.type !== 'model/selection') return
    const agent = ctx.agents.get(session.id)
    if (!agent || agent.session !== session || applyingWorkspaceModel(agent)) return
    const entry = live.get(agent)
    if (entry?.active && current(agent, entry)) {
      entry.active.modelSelected()
      if (config.syncModel === false) refreshMenu(agent, entry)
    }
    if (config.syncModel === false) return
    const owner = resolveOwner(agent)
    if (!entry || !owner || !supported || profile.home === join(owner.root, '.dsh') ||
        !matchesRoot(session.header.cwd, owner.root) || session.header.origin || session.header.delegationDepth) return
    const allowed = () => {
      const latest = resolveOwner(agent)
      const policy = agent.ctx.get('execHostPolicy')
      return current(agent, entry) && latest?.id === owner.id && latest.environment === owner.environment &&
        latest.root === owner.root && matchesRoot(session.header.cwd, owner.root) &&
        (!policy || policy.currentHost(session).kind === 'local') &&
        ctx.agentPresets.composedPreset(agent.ctx) === 'standard' && storeFor(owner).read() !== 'revoked'
    }
    // Serialize selections across tabs. Re-read the latest file for each edit.
    const pending = (saves.get(owner.root) ?? Promise.resolve()).then(async () => {
      if (!allowed()) return
      const update = await saveWorkspaceModel(owner.root, event.data, allowed)
      entry.saveError = undefined
      if (!update) return
      // Only this exact model-only change can advance an existing MCP plan.
      for (const [other, sibling] of live) {
        if (sibling.active && sibling.snapshot && sibling.snapshot.revision === update.previous &&
            resolveOwner(other)?.root === owner.root) Object.assign(sibling.snapshot, update.identity)
      }
    }).catch(() => {
      entry.saveError = 'Workspace model not saved. Check cordis.patch.yml and write permissions.'
      ctx.logger.warn(entry.saveError)
    }).finally(() => {
      if (saves.get(owner.root) === pending) saves.delete(owner.root)
      if (current(agent, entry)) schedule(agent)
    })
    saves.set(owner.root, pending)
  })

  async function withdraw(agent: Agent) {
    const owner = resolveOwner(agent)
    if (!owner) throw new Error('Workspace unavailable')
    const affected = [...live].filter(([other, entry]) =>
      entry.workspace === owner.id || resolveOwner(other)?.id === owner.id)
    const cleanup = affected.map(async ([other, entry]) => {
      entry.outcome = 'revoked'
      await release(entry)
      refreshMenu(other, entry)
    })
    try {
      storeFor(owner).write('revoked')
    } finally {
      await Promise.all(cleanup)
    }
  }

  async function applySettings(agent: Agent, entry: Observation, signal: AbortSignal,
    action: 'auto' | 'enable' | 'reload' | 'once' | 'always', reserved?: AbortSignal, reviewId?: string) {
    const owner = resolveOwner(agent)
    const { header } = agent.session
    if (!owner || !supported || !matchesRoot(header.cwd, owner.root) || header.origin || header.delegationDepth ||
        profile.home === join(owner.root, '.dsh') || await realpath(owner.root) !== owner.root) {
      return failure('No eligible workspace.')
    }
    await saves.get(owner.root)
    const snapshot = await readSnapshot(owner.root).catch(error => {
      throw error instanceof PatchError ? error : new PatchError('Workspace file or state unavailable')
    })
    if (signal.aborted || !current(agent, entry) || resolveOwner(agent)?.id !== owner.id) return failure('Workspace changed.')
    const { model } = snapshot
    const store = storeFor(owner)
    const revoked = store.read() === 'revoked'
    if (revoked && action !== 'enable') {
      entry.state = inspection('revoked')
      return 'revoked'
    }
    if (!revoked && action === 'enable') return failure('Workspace already enabled.')
    const notifySiblings = () => {
      for (const [other, sibling] of live) {
        if (other === agent || resolveOwner(other)?.id !== owner.id) continue
        // A pending mount can become stale before it publishes a review. Inspection
        // skips busy entries, so deliver the change after that operation settles.
        const refresh = () => schedule(other)
        if (sibling.task) void sibling.task.then(refresh, refresh)
        else refresh()
      }
    }
    const resume = () => {
      store.write('enabled')
      notifySiblings()
    }
    const host = snapshot.servers.length || snapshot.unsupported?.length
      ? ctx.mcpManager.list().filter(s => s.configured) : []
    const plan = planServers(snapshot.servers, new Set(host.map(s => s.name)))
    const names = snapshot.servers.map(server => server.name).filter(name => plan.get(name) !== 'inactive')
    if (!model && !names.length && !snapshot.issues) {
      if (revoked) resume()
      entry.review = undefined
      entry.once = undefined
      if (entry.active) {
        await entry.active.stop()
        entry.active = undefined
        entry.snapshot = undefined
      }
      entry.state = inspection('defaults')
      return 'defaults'
    }
    entry.state = planInspection(plan, !!model)
    const tracked = [...snapshot.servers, ...(snapshot.unsupported ?? []).map(name => ({ name, enabled: false as const }))]
    const hostUnchanged = tracked.length ? hostSnapshot(host, tracked) : undefined
    // Ignore our own changing MCP definitions, but bind consent to the Host tool surface.
    const policyKey = () => fingerprint({
      version: 1, runtime: profile.runtimeVersion, bundles: profile.startedBundles,
      preset: ctx.agentPresets.composedPreset(agent.ctx),
      modules: ctx.agentPresets.inspectCompositions(agent.ctx),
      tools: ctx.tools.getAll(agent).map(tool => tool.name).filter(name => !isMcpTool(name)).sort(),
      execution: agent.ctx.get('execHostPolicy')?.currentHost(agent.session).kind ?? 'local-default',
      rules: config.programs,
    })
    const policy = policyKey()
    const valid = () => {
      if (!current(agent, entry)) return false
      const latest = resolveOwner(agent)
      const execution = agent.ctx.get('execHostPolicy')
      return latest?.id === owner.id && latest.environment === owner.environment && latest.root === owner.root &&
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
        return await resolveLaunch(owner.root, server, config.programs, profile)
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
    if (action === 'enable' && store.read() === 'revoked') resume()
    const effectivePlan = ambiguous.size ? new Map([...plan].filter(([name]) => !ambiguous.has(name))) : plan
    const key = launches.length ? approvalKey(owner, profile.name, effectivePlan, launches) : undefined
    if (entry.once !== key) entry.once = undefined
    const approved = (stored: string | undefined) => !key || entry.once === key || stored === key
    if (action === 'once' || action === 'always') {
      if (!key || entry.review?.key !== key || entry.review.prompt.id !== reviewId ||
          !entry.active?.valid() || store.read() === 'revoked' || !valid() || signal.aborted) {
        return failure('Workspace changed. Review again.')
      }
      if (action === 'once') entry.once = key
      else {
        store.write(key)
        notifySiblings()
      }
    }
    const services = describeServices(plan, skipped, new Set(applied))
    // Never wait for a human inside Agent maintenance. A pending plan applies the
    // model and explicit disables, without mounting or probing a project client.
    let review: Observation['review']
    if (key && !approved(store.read())) {
      const items: WorkspaceReview['items'] = launches.map(launch => {
        services.set(launch.name, { state: 'pending' })
        const server = enabled[positions.get(launch.name)!]!
        return {
          name: launch.name, action: plan.get(launch.name) === 'replace' ? 'replace' : 'add',
          command: server.command, executable: launch.executable, args: [...launch.args],
          envNames: Object.keys(launch.env ?? {}).sort(),
        }
      })
      const deferred = entry.review?.key === key && entry.review.prompt.deferred
      review = { key, prompt: { id: randomUUID(), root: owner.root, items, deferred } }
    }
    const authorized = () => {
      try {
        if (!valid()) return false
        const stored = store.read()
        return stored !== 'revoked' && approved(stored) === !review && unchanged(launches)
      } catch {
        return false
      }
    }
    entry.outcome = 'starting'
    refreshMenu(agent, entry)
    if (!reserved) await agent.whenIdle()
    if (signal.aborted || !authorized()) return failure('Workspace changed. Nothing started.')
    const masks = review ? applied.filter(name => !launching.has(name) || entry.active?.names.has(name)) : applied
    const result = await activate(agent, {
      names: masks, launches: review ? [] : launches, model, issues, valid: authorized, recheck,
      services,
      changed: () => refreshMenu(agent, entry),
      previous: entry.active, eligible: permitted,
    }, signal, state => {
      entry.active = state
      entry.review = review
      entry.snapshot = snapshot
      refreshMenu(agent, entry)
    }, reserved)
    trace(result.split('. ', 1)[0]!, entry.id)
    return result
  }

  function start(agent: Agent, entry: Observation,
    { action = 'auto', signal, target, reserved, reviewId }: WorkspaceOperation = {}): Promise<OperationResult> {
    if (entry.task) return action === 'auto' ? entry.task : Promise.resolve(failure('Workspace busy. Retry when idle.'))
    if (action === 'auto' && entry.active?.valid()) {
      return Promise.resolve({ kind: 'success', text: entry.active.view().summary })
    }
    const operation = new AbortController()
    entry.operation = operation
    entry.workspace = resolveOwner(agent)?.id
    if (action !== 'retry' && (!entry.outcome || signal)) entry.outcome = 'checking'
    const external = signal ?? reserved
    const cancelled = external ? AbortSignal.any([external, operation.signal]) : operation.signal
    const task = action === 'retry'
      ? entry.active?.retry(cancelled, target) ?? Promise.resolve('No active project MCP servers.')
      : applySettings(agent, entry, cancelled, action, reserved, reviewId)
    entry.task = task
      .catch(async error => {
        if (error instanceof PatchError && !cancelled.aborted && current(agent, entry)) {
          const state = inspectionError(error)
          entry.state = state
          entry.review = undefined
          // A status query may never follow a failed reload. Withdraw the old
          // clients now, but keep their masks until a valid plan takes over.
          try {
            await entry.active?.suspend()
          } catch {
            return failure(state.text + '. MCP cleanup unconfirmed.')
          }
          return failure(state.text)
        }
        return failure('Workspace operation failed. Check status before continuing.')
      })
      .then(result => {
        const outcome: OperationResult = typeof result === 'string' ? { kind: 'success', text: result } : result
        if (action !== 'retry' && !cancelled.aborted && current(agent, entry)) {
          entry.outcome = outcome.text
          if (!entry.active && outcome.text !== 'revoked') trace('inactive', entry.id)
        }
        return outcome
      }).finally(() => {
        entry.task = undefined
        entry.operation = undefined
        if (reviewId) schedule(agent)
        refreshMenu(agent, entry)
      })
    return entry.task
  }

  async function inspect(agent: Agent, entry: Observation, fresh: () => boolean): Promise<Inspection> {
    const { header } = agent.session
    if (header.origin === 'subagent' || header.origin === 'side' || header.delegationDepth) return inspection('ineligible')
    const owner = resolveOwner(agent)
    if (!owner) return inspection('pending-attachment')
    if (!matchesRoot(header.cwd, owner.root)) return inspection('root-mismatch')
    if (profile?.home === join(owner.root, '.dsh')) return inspection('host-home')
    const policy = agent.ctx.get('execHostPolicy')
    if (policy && policy.currentHost(agent.session).kind !== 'local') return inspection('remote')
    if (await realpath(owner.root) !== owner.root || !fresh()) return inspection('stale')
    await saves.get(owner.root)
    const snapshot = await readSnapshot(owner.root)
    if (!fresh()) return inspection('stale')
    const latest = resolveOwner(agent)
    if (latest?.id !== owner.id || latest.environment !== owner.environment || latest.root !== owner.root) return inspection('stale')
    const { servers, revision, model, issues } = snapshot
    if (entry.active && entry.snapshot?.revision !== revision && !entry.active.valid()) {
      await entry.active.suspend()
      if (!fresh()) return inspection('stale')
    }
    // A replacement can land after the read or during cleanup. Reinspect it
    // before dropping masks or starting automatic maintenance on an old plan.
    if (revision !== 'missing' && !snapshot.unchanged()) {
      entry.dirty = true
      return inspection('stale')
    }
    const inherited = new Set(servers.length || issues
      ? ctx.mcpManager.list().filter(server => server.configured).map(server => server.name) : [])
    const actions = planServers(servers, inherited)
    if (!model && !issues && servers.every(server => actions.get(server.name) === 'inactive')) {
      if (entry.active && !entry.task && agent.status === 'idle') await release(entry)
      if (supported && storeFor(owner).read() === 'revoked') return inspection('revoked')
      return inspection('defaults')
    }
    if (agent.status === 'idle' && supported &&
        !entry.active?.valid() && !entry.task && !entry.preparing &&
        !(entry.active?.restricted() && entry.snapshot?.revision === revision)) {
      if (storeFor(owner).read() === 'revoked') entry.outcome = 'revoked'
      else void start(agent, entry)
    }
    return planInspection(actions, !!model)
  }

  function schedule(agent: Agent) {
    const entry = live.get(agent)
    if (!entry || stopping) return
    entry.dirty = true
    if (entry.pending) return
    // Creation is serialized by DSH. Yield now and coalesce attachment notifications.
    entry.pending = Promise.resolve().then(async () => {
      while (entry.dirty && current(agent, entry)) {
        entry.dirty = false
        if (entry.active && !entry.active.valid()) {
          if (!entry.task) entry.outcome = undefined
          await entry.active.suspend()
        }
        // A reload replaces the inspection object even when the summary is unchanged.
        // An older read must not suspend, release or overwrite the newer plan.
        const previous = entry.state
        const fresh = () => entry.state === previous && current(agent, entry)
        const state = await inspect(agent, entry, fresh).catch(inspectionError)
        if (!fresh()) continue
        if (state.kind === 'inspection-failed' && entry.active) await entry.active.suspend()
        if (!fresh() || entry.dirty || state.text === entry.state?.text) continue
        entry.state = state
        trace(state.text, entry.id)
        if (state.kind === 'inspection-failed') ctx.logger.warn('Workspace inspection failed. Check /workspace.')
        if (state.kind !== 'plan-only') entry.outcome = undefined
      }
    }).finally(() => {
      entry.pending = undefined
      refreshMenu(agent, entry)
      if (entry.dirty && current(agent, entry)) schedule(agent)
    }).catch(() => {
      if (!stopping) ctx.logger.warn('Workspace observation interrupted.')
    })
  }

  function attach(agent: Agent) {
    if (stopping || live.has(agent)) return
    const entry: Observation = { id: ++nextId, dirty: false }
    live.set(agent, entry)
    const menu = supported && agent.ctx.inject(['commands'], scoped => {
      if (scopeOf(scoped) !== agent || !current(agent, entry)) return
      entry.commands = scoped.commands
      refreshMenu(agent, entry)
      scoped.effect(() => () => {
        entry.commands = undefined
        entry.menu = undefined
      })
    })
    entry.detach = agent.ctx.effect(() => async () => {
      await Promise.all([menu && menu.dispose(), release(entry)])
    })
    trace('created', entry.id)
    schedule(agent)
  }

  ctx.effect(() => async () => {
    stopping = true
    themes?.dispose()
    const work = [...live.values()].flatMap(entry => [entry.pending, entry.preparing, release(entry)])
    for (const entry of live.values()) entry.detach?.()
    live.clear()
    await Promise.allSettled([...work, ...saves.values()])
    trace('unloaded')
  })
  ctx.on('session/created', () => { trace('session-created') })
  ctx.on('agent/created', ({ agent }) => { attach(agent) })
  ctx.on('domain/changed', ({ domain, value }) => {
    if (domain !== 'workspace') return
    trace('workspace-changed')
    // A durable membership update can precede registry visibility. Reserve the idle
    // Agent now so that DSH queues an immediate followup behind workspace setup.
    if (supported && value && typeof value === 'object' && 'sessionIds' in value && Array.isArray(value.sessionIds)) {
      const sessions = new Set(value.sessionIds)
      for (const [agent, entry] of live) {
        if (!sessions.has(agent.session.id) || entry.workspace || entry.preparing || entry.task ||
            agent.status !== 'idle' || !current(agent, entry)) continue
        try {
          entry.preparing = agent.runMaintenance(async reserved => {
            await new Promise<void>(resolve => setImmediate(resolve))
            if (reserved.aborted || !current(agent, entry) || !resolveOwner(agent)) return
            await start(agent, entry, { reserved })
          }).catch(() => trace('attachment-deferred', entry.id)).finally(() => {
            entry.preparing = undefined
            schedule(agent)
          })
        } catch {
          trace('attachment-busy', entry.id)
        }
      }
    }
    // The storage event can precede the registry's in-memory membership update.
    setImmediate(() => {
      for (const agent of live.keys()) schedule(agent)
    })
  })
  ctx.on('mcp-manager/status', () => {
    for (const agent of live.keys()) schedule(agent)
  })
  ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'idle') schedule(agent)
  })
  ctx.on('agent/pre-step', ({ agent }, next) => {
    trace('pre-step', live.get(agent)?.id)
    schedule(agent)
    return next()
  })
  ctx.on('agent/disposed', ({ agent }) => {
    trace('disposed', live.get(agent)?.id)
    live.delete(agent)
  })
  function serviceReport(entry: Observation) {
    // Inherited servers can change without rebuilding the project connections.
    const host = ctx.mcpManager.list().filter(server => server.configured).map(server => server.name)
    if (entry.active) return entry.active.details(host)
    return entry.state?.kind === 'defaults' ? formatServices(new Map(), host) : ''
  }

  const command: CommandDefinition = {
    name: 'workspace',
    description: 'Workspace settings',
    input: { hint: '[reload]' },
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      const entry = live.get(agent)
      if (!entry || !current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
      const action = rawInput?.trim()
      try {
        if (action === 'reload') {
          await entry.preparing
          if (!current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
          const result = await start(agent, entry, { action, signal })
          return result.kind === 'error' ? result : { kind: 'success', text: result.text + serviceReport(entry) }
        }
        if (action) {
          const toggle = /^them\s+(enable|disable|disabel)$/.exec(action)
          if (toggle && themes && !signal?.aborted) {
            const enable = toggle[1] === 'enable'
            if (themes.setEnabled(enable)) {
              return { kind: 'success', text: 'Workspace theme ' + (enable ? 'enabled.' : 'disabled.') }
            }
          }
          return { kind: 'error', text: 'Usage: /workspace ' + workspaceHint() }
        }
      } catch {
        return { kind: 'error', text: 'Workspace operation failed. Check status before continuing.' }
      }
      schedule(agent)
      await entry.pending
      if (!current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
      const status = entry.active?.view().summary ?? entry.state?.text ?? 'pending'
      const detail = entry.active && entry.state?.kind === 'inspection-failed' ? entry.state.text
        : entry.outcome && entry.outcome !== status && !entry.active?.valid() ? entry.outcome : ''
      const retry = !entry.task && entry.active?.canRetry()
      const report = serviceReport(entry)
      const themeAction = themes?.action()
      return {
        kind: 'success',
        text: 'Workspace settings: ' + [status, detail, entry.saveError,
          !entry.active && entry.state?.kind !== 'defaults' && 'Host defaults may apply',
          retry && 'Retry failed servers in the Workspace MCP panel',
        ].filter(Boolean).map(part => String(part).replace(/\.$/, '')).join('. ') + report +
          (themeAction ? '\nTheme: /workspace ' + themeAction : ''),
      }
    },
  }
  ctx.commands.register(command)
  trace('loaded')
  for (const agent of ctx.agents.list()) attach(agent)
}
