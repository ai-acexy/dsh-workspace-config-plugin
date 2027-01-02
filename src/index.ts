import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-exec-host-policy'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import type {} from '@deepseek-ai/dsh-storage-domain'
import type {} from '@deepseek-ai/dsh-workspace'
import { realpath } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { PatchError, readSnapshot } from './config.js'
import { activate } from './mcp/activation.js'
import { applyingWorkspaceModel } from './model.js'
import { saveWorkspaceModel } from './model-sync.js'
import { unchanged, type ProgramRule } from './review.js'
import { registerWorkspaceRpc, type Operation, type WorkspacePreview } from './rpc.js'
import { ThemeSchedule } from './themes/index.js'
import { TrustStore, type WorkspaceOwner } from './trust.js'
import { workspaceCommand, workspaceHint } from './workspace/command.js'
import { matchesRoot, resolveOwner, sameOwner } from './workspace/ownership.js'
import { planWorkspace, prepareLaunches } from './workspace/plan.js'
import { failure, outcome, type OperationResult } from './workspace/result.js'
import { inspection, inspectionError, planInspection, type AgentWorkspaceState, type Inspection } from './workspace/state.js'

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

interface WorkspaceOperation {
  action?: 'auto' | 'enable' | 'reload' | 'retry' | 'once' | 'always'
  reviewId?: string
  signal?: AbortSignal
  target?: string
  reserved?: AbortSignal
}

export function apply(ctx: Context, config: Config = {}): void {
  // Desktop uses the same Web client and services, with its own Host profile.
  const profile = ctx.get('profileContext')
  const supported = profile?.name === 'web' || profile?.name === 'desktop'
  const live = new Map<Agent, AgentWorkspaceState>()
  const saves = new Map<string, Promise<void>>()
  let nextId = 0
  let sequence = 0
  let stopping = false
  const themes = supported && profile.dir ? new ThemeSchedule(profile.dir, () => {
    if (stopping) return
    for (const [agent, entry] of live) refreshMenu(agent, entry)
  }) : undefined

  function trace(event: string, id = 0) {
    if (config.debug === true) console.info(`workspace-config seq=${++sequence} agent=${id} ${event}`)
  }

  function isCurrentAgent(agent: Agent, entry: AgentWorkspaceState) {
    return !stopping && live.get(agent) === entry && ctx.agents.get(agent.session.id) === agent
  }

  function panelOwner(agent: Agent, entry: AgentWorkspaceState) {
    const configured = entry.active || entry.state?.kind === 'plan-only' || entry.outcome?.phase === 'revoked' ||
      entry.state?.kind === 'revoked'
    if (!configured && (!supported || entry.state?.kind !== 'inspection-failed')) return
    const owner = resolveOwner(ctx, agent)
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
    if (!entry || !isCurrentAgent(agent, entry)) return
    const view = entry.active?.view()
    const status = view?.summary ?? entry.outcome?.summary ?? entry.state?.text ?? 'checking'
    const detail = view?.phase === 'suspended' && entry.state?.kind === 'inspection-failed'
      ? ' ' + entry.state.text : ''
    const owner = panelOwner(agent, entry)
    // A failed resume attempt must not switch the button while the workspace is still paused.
    const paused = owner && !entry.active ? storeFor(owner).read() === 'revoked' : false
    const phase = paused ? 'paused' : view?.phase ?? (entry.task ? 'starting' : 'blocked')
    return {
      workspaceId: owner?.id,
      // The native composer follows the profile even when there are no workspace controls.
      theme: themes?.panel(),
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
    signal: AbortSignal, target?: string, reviewId?: string): Promise<OperationResult> {
    const entry = live.get(agent)
    if (!entry) return failure('Agent unavailable.')
    // A pause must be able to cancel the very maintenance task preparing this session.
    if (action !== 'disable') await entry.preparing
    if (reviewId) await entry.task
    const owner = panelOwner(agent, entry)
    const { header } = agent.session
    if (signal.aborted || !isCurrentAgent(agent, entry) || !owner || owner.id !== workspaceId ||
        header.origin || header.delegationDepth || !matchesRoot(header.cwd, owner.root)) return failure('Workspace unavailable.')
    if (action === 'disable') {
      await withdraw(agent)
      return outcome('revoked')
    }
    if (action === 'once' || action === 'always' || action === 'later') {
      // A delayed click must never authorize a different Agent or a replaced prompt.
      if (!entry.review || reviewId !== entry.review.prompt.id || !entry.active?.valid()) {
        schedule(agent)
        return failure('Workspace changed. Review again.')
      }
      if (action === 'later') {
        entry.review.prompt = { ...entry.review.prompt, id: randomUUID(), deferred: true }
        refreshMenu(agent, entry)
        return outcome('deferred')
      }
    }
    return start(agent, entry, { action, signal, target, reviewId })
  }

  if (supported) registerWorkspaceRpc(ctx, { preview, operate })

  // A scoped registration invalidates Web's command catalog without exposing the report in the menu.
  function refreshMenu(agent: Agent, entry: AgentWorkspaceState) {
    if (!entry.commands || !isCurrentAgent(agent, entry)) return
    try {
      const hint = workspaceHint(themes)
      const signature = JSON.stringify([hint, preview(agent)])
      if (entry.menu?.signature === signature) return
      entry.menu?.dispose()
      entry.menu = undefined
      const dispose = entry.commands.register({ ...command, input: { hint } })
      entry.menu = { signature, dispose }
    } catch {
      trace('menu-unavailable', entry.id)
      ctx.logger.warn('Workspace command preview unavailable.')
    }
  }

  async function release(entry: AgentWorkspaceState) {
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
    if (entry?.active && isCurrentAgent(agent, entry)) {
      entry.active.modelSelected()
      if (config.syncModel === false) refreshMenu(agent, entry)
    }
    if (config.syncModel === false) return
    const owner = resolveOwner(ctx, agent)
    if (!entry || !owner || !supported || profile.home === join(owner.root, '.dsh') ||
        !matchesRoot(session.header.cwd, owner.root) || session.header.origin || session.header.delegationDepth) return
    const allowed = () => {
      const latest = resolveOwner(ctx, agent)
      const policy = agent.ctx.get('execHostPolicy')
      return isCurrentAgent(agent, entry) && sameOwner(latest, owner) && matchesRoot(session.header.cwd, owner.root) &&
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
            resolveOwner(ctx, other)?.root === owner.root) Object.assign(sibling.snapshot, update.identity)
      }
    }).catch(() => {
      entry.saveError = 'Workspace model not saved. Check cordis.patch.yml and write permissions.'
      ctx.logger.warn(entry.saveError)
    }).finally(() => {
      if (saves.get(owner.root) === pending) saves.delete(owner.root)
      if (isCurrentAgent(agent, entry)) schedule(agent)
    })
    saves.set(owner.root, pending)
  })

  async function withdraw(agent: Agent) {
    const owner = resolveOwner(ctx, agent)
    if (!owner) throw new Error('Workspace unavailable')
    const affected = [...live].filter(([other, entry]) =>
      entry.workspace === owner.id || resolveOwner(ctx, other)?.id === owner.id)
    const cleanup = affected.map(async ([other, entry]) => {
      entry.outcome = outcome('revoked')
      await release(entry)
      refreshMenu(other, entry)
    })
    try {
      storeFor(owner).write('revoked')
    } finally {
      await Promise.all(cleanup)
    }
  }

  async function applySettings(agent: Agent, entry: AgentWorkspaceState, signal: AbortSignal,
    action: 'auto' | 'enable' | 'reload' | 'once' | 'always', reserved?: AbortSignal, reviewId?: string) {
    const owner = resolveOwner(ctx, agent)
    const { header } = agent.session
    if (!owner || !supported || !matchesRoot(header.cwd, owner.root) || header.origin || header.delegationDepth ||
        profile.home === join(owner.root, '.dsh') || await realpath(owner.root) !== owner.root) {
      return failure('No eligible workspace.')
    }
    await saves.get(owner.root)
    const readStarted = config.debug === true ? performance.now() : undefined
    const snapshot = await readSnapshot(owner.root).catch(error => {
      throw error instanceof PatchError ? error : new PatchError('Workspace file or state unavailable')
    })
    if (readStarted !== undefined) trace('config-read-ms=' + Math.round(performance.now() - readStarted), entry.id)
    if (signal.aborted || !isCurrentAgent(agent, entry) || resolveOwner(ctx, agent)?.id !== owner.id) return failure('Workspace changed.')
    const { model } = snapshot
    const store = storeFor(owner)
    const revoked = store.read() === 'revoked'
    if (revoked && action !== 'enable') {
      entry.state = inspection('revoked')
      return outcome('revoked')
    }
    if (!revoked && action === 'enable') return failure('Workspace already enabled.')
    const notifySiblings = () => {
      for (const [other, sibling] of live) {
        if (other === agent || resolveOwner(ctx, other)?.id !== owner.id) continue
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
    const workspace = planWorkspace(ctx, snapshot)
    if (workspace.defaults) {
      if (revoked) resume()
      entry.review = undefined
      entry.once = undefined
      if (entry.active) {
        await entry.active.stop()
        entry.active = undefined
        entry.snapshot = undefined
      }
      entry.state = inspection('defaults')
      return outcome('defaults')
    }
    entry.state = planInspection(workspace.plan, !!model)
    const prepared = await prepareLaunches(ctx, {
      agent, owner, profile, entry, workspace, snapshot, programs: config.programs,
      signal, isCurrent: () => isCurrentAgent(agent, entry),
    })
    if ('phase' in prepared) return prepared
    const { key, launches, launching, applied, issues, services, describeReview, valid, recheck, permitted } = prepared
    if (signal.aborted || !valid()) return failure('Workspace changed. Nothing started.')
    if (action === 'enable' && store.read() === 'revoked') resume()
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
    // Never wait for a human inside Agent maintenance. A pending plan applies the
    // model and explicit disables, without mounting or probing a project client.
    const review = key && !approved(store.read()) ? describeReview(key) : undefined
    const authorized = () => {
      try {
        if (!valid()) return false
        const stored = store.read()
        return stored !== 'revoked' && approved(stored) === !review && unchanged(launches)
      } catch {
        return false
      }
    }
    entry.outcome = outcome('starting')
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
    trace(result.phase, entry.id)
    return result
  }

  function start(agent: Agent, entry: AgentWorkspaceState,
    { action = 'auto', signal, target, reserved, reviewId }: WorkspaceOperation = {}): Promise<OperationResult> {
    if (entry.task) return action === 'auto' ? entry.task : Promise.resolve(failure('Workspace busy. Retry when idle.'))
    if (action === 'auto' && entry.active?.valid()) {
      return Promise.resolve(entry.active.status())
    }
    const operation = new AbortController()
    entry.operation = operation
    entry.workspace = resolveOwner(ctx, agent)?.id
    if (action !== 'retry' && (!entry.outcome || signal)) entry.outcome = outcome('checking')
    const external = signal ?? reserved
    const cancelled = external ? AbortSignal.any([external, operation.signal]) : operation.signal
    const task = action === 'retry'
      ? entry.active?.retry(cancelled, target) ?? Promise.resolve(failure('No active project MCP servers.'))
      : applySettings(agent, entry, cancelled, action, reserved, reviewId)
    entry.task = task
      .catch(async error => {
        if (error instanceof PatchError && !cancelled.aborted && isCurrentAgent(agent, entry)) {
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
        if (action !== 'retry' && !cancelled.aborted && isCurrentAgent(agent, entry)) {
          entry.outcome = result
          if (!entry.active && result.phase !== 'revoked') trace('inactive', entry.id)
        }
        return result
      }).finally(() => {
        entry.task = undefined
        entry.operation = undefined
        if (reviewId) schedule(agent)
        refreshMenu(agent, entry)
      })
    return entry.task
  }

  async function inspect(agent: Agent, entry: AgentWorkspaceState, fresh: () => boolean): Promise<Inspection> {
    const { header } = agent.session
    if (header.origin === 'subagent' || header.origin === 'side' || header.delegationDepth) return inspection('ineligible')
    const owner = resolveOwner(ctx, agent)
    if (!owner) return inspection('pending-attachment')
    if (!matchesRoot(header.cwd, owner.root)) return inspection('root-mismatch')
    if (profile?.home === join(owner.root, '.dsh')) return inspection('host-home')
    const policy = agent.ctx.get('execHostPolicy')
    if (policy && policy.currentHost(agent.session).kind !== 'local') return inspection('remote')
    if (await realpath(owner.root) !== owner.root || !fresh()) return inspection('stale')
    await saves.get(owner.root)
    const snapshot = await readSnapshot(owner.root)
    if (!fresh()) return inspection('stale')
    if (!sameOwner(resolveOwner(ctx, agent), owner)) return inspection('stale')
    const { revision, model } = snapshot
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
    const { plan, defaults } = planWorkspace(ctx, snapshot)
    if (defaults) {
      if (entry.active && !entry.task && agent.status === 'idle') await release(entry)
      if (supported && storeFor(owner).read() === 'revoked') return inspection('revoked')
      return inspection('defaults')
    }
    if (agent.status === 'idle' && supported &&
        !entry.active?.valid() && !entry.task && !entry.preparing &&
        !(entry.active?.restricted() && entry.snapshot?.revision === revision)) {
      if (storeFor(owner).read() === 'revoked') entry.outcome = outcome('revoked')
      else void start(agent, entry)
    }
    return planInspection(plan, !!model)
  }

  function schedule(agent: Agent) {
    const entry = live.get(agent)
    if (!entry || stopping) return
    entry.dirty = true
    if (entry.pending) return
    // Creation is serialized by DSH. Yield now and coalesce attachment notifications.
    entry.pending = Promise.resolve().then(async () => {
      while (entry.dirty && isCurrentAgent(agent, entry)) {
        entry.dirty = false
        if (entry.active && !entry.active.valid()) {
          if (!entry.task) entry.outcome = undefined
          await entry.active.suspend()
        }
        // A reload replaces the inspection object even when the summary is unchanged.
        // An older read must not suspend, release or overwrite the newer plan.
        const previous = entry.state
        const fresh = () => entry.state === previous && isCurrentAgent(agent, entry)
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
      if (entry.dirty && isCurrentAgent(agent, entry)) schedule(agent)
    }).catch(() => {
      if (!stopping) ctx.logger.warn('Workspace observation interrupted.')
    })
  }

  function attach(agent: Agent) {
    if (stopping || live.has(agent)) return
    const entry: AgentWorkspaceState = { id: ++nextId, dirty: false }
    live.set(agent, entry)
    const menu = supported && agent.ctx.inject(['commands'], scoped => {
      if (scopeOf(scoped) !== agent || !isCurrentAgent(agent, entry)) return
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
  if (config.debug === true) ctx.on('session/created', () => trace('session-created'))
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
            agent.status !== 'idle' || !isCurrentAgent(agent, entry)) continue
        try {
          entry.preparing = agent.runMaintenance(async reserved => {
            await new Promise<void>(resolve => setImmediate(resolve))
            if (reserved.aborted || !isCurrentAgent(agent, entry) || !resolveOwner(ctx, agent)) return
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

  const command = workspaceCommand(ctx, {
    themes, schedule,
    current(agent) {
      const entry = live.get(agent)
      return entry && isCurrentAgent(agent, entry) ? entry : undefined
    },
    reload: (agent, entry, signal) => start(agent, entry, { action: 'reload', signal }),
  })
  ctx.commands.register(command)
  trace('loaded')
  for (const agent of ctx.agents.list()) attach(agent)
}
