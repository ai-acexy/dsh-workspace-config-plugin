import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import { applyDefaultModel, matchesModel, type ModelStatus } from '../model.js'
import { isolateServers } from './isolation.js'
import { createScopedClient, type ApprovedLaunch } from './scoped-client.js'
import { failure, type OperationResult, type WorkspaceStatus } from '../workspace/result.js'

export interface ServiceStatus {
  state: 'inherited' | 'disabled' | 'blocked' | 'fallback' | 'pending' | 'queued' | 'starting' | 'ready' | 'timeout' | 'failed' | 'disconnected'
  ms?: number
  elapsed?: number
  disableFailed?: boolean
}

export interface WorkspaceView extends WorkspaceStatus {
  services: Array<ServiceStatus & { name: string, tools: string[] }>
}

export interface ActiveWorkspace {
  names: ReadonlySet<string>
  readonly workspaceModel?: ModelSelection
  modelSelected(): void
  checkInherited(check: () => boolean): boolean
  canRetry(): boolean
  retry(signal: AbortSignal, target?: string): Promise<OperationResult>
  stop(): Promise<void>
  suspend(): Promise<void>
  valid(): boolean
  restricted(): boolean
  status(): WorkspaceStatus
  view(): WorkspaceView
  details(inherited?: Iterable<string>): string
}

export interface Activation {
  model?: ModelSelection
  issues?: string[]
  services?: ReadonlyMap<string, ServiceStatus>
  names: string[]
  launches: ApprovedLaunch[]
  valid(): boolean
  recheck(targets?: readonly ApprovedLaunch[]): Promise<boolean>
  previous?: ActiveWorkspace
  eligible(names: string[]): boolean
  changed?(): void
}

const maxParallelStarts = 4

export function formatServices(services: ReadonlyMap<string, ServiceStatus>, inherited: Iterable<string> = []) {
  const current = new Map(services)
  for (const name of inherited) {
    if (!current.has(name) && /^[\w-]{1,32}$/.test(name)) current.set(name, { state: 'inherited' })
  }
  const rows = [...current].map(([name, { state, ms, elapsed, disableFailed }]) => {
    const label = state === 'failed' ? 'startup failed'
      : disableFailed ? 'fallback (disable not applied, inherits Host settings)'
      : state === 'fallback' ? 'fallback (project blocked, inherits Host settings)' : state
    const time = ms === undefined ? '' : '  ' + ms + ' ms'
    const limit = state === 'timeout' ? ' limit  ' + elapsed + ' ms elapsed' : ''
    return name + '  ' + label + time + limit
  })
  return rows.length ? '\nMCP\n' + rows.join('\n') : ''
}

// Only the owner may release the mask. A failed connection must not expose its global namesake.
export async function activate(agent: Agent, plan: Activation, signal: AbortSignal,
  publish: (state: ActiveWorkspace) => void, reserved?: AbortSignal): Promise<WorkspaceStatus> {
  async function mount(maintenance: AbortSignal) {
    const lifetime = new AbortController()
    const cancellation = AbortSignal.any([signal, maintenance, lifetime.signal])
    let policyBlocked = false
    let cleanupFailed = false
    const valid = () => !policyBlocked && !cleanupFailed && !lifetime.signal.aborted && plan.valid()
    async function fresh(attempt = cancellation, targets?: readonly ApprovedLaunch[]) {
      if (attempt.aborted || !valid()) return false
      return await plan.recheck(targets) && !attempt.aborted && valid()
    }
    if (!await fresh()) throw new Error('Stale workspace plan')
    if (plan.previous) {
      await plan.previous.suspend()
      if (!await fresh()) throw new Error('Stale workspace plan')
    }
    const eligible = () => plan.eligible(plan.names)
    if (!(plan.previous ? plan.previous.checkInherited(eligible) : eligible())) {
      throw new Error('Restricted tool namespace')
    }
    const names = new Set(plan.names)
    function restricted() {
      if (policyBlocked || lifetime.signal.aborted || !plan.launches.length) return
      policyBlocked = true
      // Deny immediately, then close outside the synchronous tools/change dispatch.
      queueMicrotask(() => {
        void state.suspend().catch(() => agent.ctx.logger.warn('Workspace MCP cleanup unconfirmed'))
          .finally(() => plan.changed?.())
      })
    }
    const mask = names.size ? isolateServers(agent, names, valid, restricted) : undefined
    let modelStatus: ModelStatus | undefined
    const clients = new Map<string, () => Promise<void>>()
    const services = new Map(plan.services)
    const disabled = [...names].filter(name => services.get(name)?.state === 'disabled').length
    const pending = [...services.values()].some(service => service.state === 'pending')
    const blockedOnly = !plan.launches.length && !plan.model && !disabled &&
      [...services.values()].some(service => service.state === 'blocked') &&
      ![...services.values()].some(service => service.state === 'fallback')
    const failures = new Map<string, string>()
    for (const { name } of plan.launches) services.set(name, { state: 'queued' })
    let closing: Promise<void> | undefined
    let releasing: Promise<void> | undefined
    let starting = true

    // Only the panel and the mention menu need the tool catalog.
    function status(): WorkspaceStatus & { connected?: number } {
      if (cleanupFailed) return { phase: 'suspended', summary: 'suspended. MCP cleanup unconfirmed.' }
      if (policyBlocked) return { phase: 'blocked', summary: 'blocked. Restricted tool namespace. Use /workspace reload.' }
      if (!valid()) return { phase: 'suspended', summary: 'suspended. Previous access is blocked.' }
      const alerts = [...failures.values()].join('')
      const connected = plan.launches.filter(item => mask?.ready(item.name)).length
      const degraded = plan.issues?.length || modelStatus === 'unavailable' || connected < plan.launches.length
      const phase = starting ? 'starting' : pending ? 'pending' : blockedOnly ? 'blocked' : degraded ? 'degraded' : 'ready'
      const model = modelStatus === 'workspace' && plan.model && !matchesModel(agent, plan.model)
        ? 'session' : modelStatus
      const summary = starting ? 'starting' + alerts : phase + ' connected=' + connected + ' disabled=' + disabled +
        (model ? ' model=' + model : '') + (pending ? '. Review in Workspace MCP' : '') +
        alerts + (plan.issues?.length ? '. ' + plan.issues.join('. ') : '')
      return { phase, summary, connected, modelUnavailable: model === 'unavailable' }
    }

    const state: ActiveWorkspace = {
      names,
      get workspaceModel() { return modelStatus === 'workspace' ? plan.model : undefined },
      modelSelected() {
        if (modelStatus === 'unavailable') modelStatus = 'session'
      },
      checkInherited: mask?.checkInherited ?? (check => check()),
      canRetry: () => valid() && failures.size > 0 && !starting,
      async retry(request, target) {
        const stale = failure('Workspace changed. Use /workspace reload.')
        if (!valid()) return stale
        const selected = plan.launches.filter(({ name }) => failures.has(name) && (!target || name === target))
        if (!selected.length) return failure(target ? 'No failed project MCP with that name.' : 'No failed project MCP servers.')
        if (starting || agent.status !== 'idle') return failure('Workspace busy. Retry when idle.')
        return agent.runMaintenance(async maintenance => {
          const attempt = AbortSignal.any([request, maintenance, lifetime.signal])
          if (!await fresh(attempt, selected)) return stale
          // Only release failed clients. Keep the mask and every healthy binding in place.
          await Promise.all(selected.map(({ name }) => clients.get(name)?.()))
          if (!await fresh(attempt, selected)) return stale
          if (!state.checkInherited(() => plan.eligible(selected.map(item => item.name)))) {
            return failure('Restricted tool namespace. Nothing started.')
          }
          starting = true
          plan.changed?.()
          try {
            await startClients(selected, attempt)
            if (!await fresh(attempt, selected)) return stale
          } finally {
            starting = false
            plan.changed?.()
          }
          return status()
        })
      },
      valid,
      restricted: () => policyBlocked || cleanupFailed,
      suspend() {
        lifetime.abort()
        return closing ??= (async () => {
          const results = await Promise.allSettled([...clients.values()].map(close => close()))
          if (results.some(result => result.status === 'rejected')) throw new Error('Cleanup unconfirmed')
        })()
      },
      stop() {
        return releasing ??= state.suspend().then(() => mask?.dispose())
      },
      status,
      view() {
        const { connected, ...summary } = status()
        if (connected === undefined) return { ...summary, services: [] }
        // Pending approvals and disable-only plans have no local catalog to enumerate.
        const tools = connected ? mask?.toolNames() : undefined
        const catalog = [...services].flatMap(([name, status]) => {
          if (status.state === 'inherited') return []
          const names = status.state === 'ready' ? tools?.get(name) : undefined
          return [{ name, ...status, tools: names ?? [] }]
        })
        return { ...summary, services: catalog }
      },
      details: inherited => valid() ? formatServices(services, inherited) : '',
    }
    async function startClients(launches: ApprovedLaunch[], attempt: AbortSignal) {
      async function connect(launch: ApprovedLaunch) {
        if (!mask) throw new Error('Missing MCP isolation')
        if (!await fresh(attempt, [launch])) throw new Error('Stale workspace plan')
        const started = performance.now()
        const { name, timeouts: { startupTimeoutMs } } = launch
        services.set(name, { state: 'starting' })
        plan.changed?.()
        const elapsed = () => Math.round(performance.now() - started)
        let disposal: Promise<void> | undefined
        const close = () => disposal ??= client.dispose().then(() => {
          if (clients.get(name) === close) clients.delete(name)
        }, () => {
          cleanupFailed = true
          plan.changed?.()
          throw new Error('MCP cleanup unconfirmed')
        })
        function failed(reason: 'timeout' | 'failed' | 'disconnected') {
          const limit = reason === 'timeout' ? ' (' + startupTimeoutMs + ' ms)' : ''
          failures.set(name, '. MCP ' + reason + ': ' + name + limit)
          services.set(name, reason === 'timeout'
            ? { state: reason, ms: startupTimeoutMs, elapsed: elapsed() }
            : { state: reason, ms: reason === 'failed' ? elapsed() : undefined })
          plan.changed?.()
        }
        const client = createScopedClient(agent, launch, attempt, status => {
          mask.bind(launch.name, status)
          failures.delete(name)
          services.set(name, { state: 'ready', ms: elapsed() })
          plan.changed?.()
          // With reconnect off, DSH retains disconnected definitions until the owner disposes them.
          status.onChange(next => {
            if (next.state !== 'failed' || lifetime.signal.aborted || clients.get(name) !== close) return
            failed('disconnected')
            queueMicrotask(() => {
              void close().catch(() => agent.ctx.logger.warn('Disconnected MCP cleanup unconfirmed'))
            })
          })
        }, failed)
        clients.set(name, close)
        try {
          await client.await()
        } catch {
          if (services.get(name)?.state === 'starting') failed('failed')
          await close()
        }
      }
      // Pull the next service as soon as one slot frees up. All workers share cancellation.
      const queue = launches.values()
      async function worker() {
        for (const launch of queue) await connect(launch)
      }
      const results = await Promise.allSettled(Array.from({ length: Math.min(launches.length, maxParallelStarts) }, worker))
      const rejected = results.find(result => result.status === 'rejected')
      if (rejected) throw rejected.reason
    }
    publish(state)
    try {
      const previousModel = plan.previous?.workspaceModel
      if (plan.previous) {
        await plan.previous.stop()
        // Retries retain the live plan, not the chain of earlier reloads.
        plan.previous = undefined
        mask?.refresh()
      }
      // Web shows the session model while MCP clients are still starting.
      if (plan.model) {
        if (!await fresh()) throw new Error('Stale workspace plan')
        // Moving from review to an approved plan must not reclassify the model
        // already selected by the workspace as a user's manual selection.
        modelStatus = previousModel && matchesModel(agent, previousModel) && matchesModel(agent, plan.model)
          ? 'workspace' : await applyDefaultModel(agent, plan.model, cancellation, valid)
      }
      await startClients(plan.launches, cancellation)
      if (signal.aborted) throw new Error('Activation cancelled')
      if (maintenance.aborted) throw new Error(maintenance.reason?.kind === 'disposed' ? 'Agent disposed' : 'Agent interrupted')
      if (lifetime.signal.aborted) throw new Error('Access withdrawn')
      if (!await fresh()) throw new Error('Stale workspace plan')
      starting = false
      return status()
    } catch (error) {
      await state.suspend()
      throw error
    }
  }
  return reserved ? mount(reserved) : agent.runMaintenance(mount)
}
