import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import { applyDefaultModel, matchesModel, type ModelStatus } from './model.js'
import { isolateServers } from './isolation.js'
import { createScopedClient, type ApprovedLaunch } from './scoped-client.js'

export interface ActiveWorkspace {
  names: ReadonlySet<string>
  checkInherited(check: () => boolean): boolean
  canRetry(): boolean
  retry(signal: AbortSignal, target?: string): Promise<string>
  stop(): Promise<void>
  suspend(): Promise<void>
  valid(): boolean
  status(): string
  details(): string
}

export interface Activation {
  model?: ModelSelection
  issues?: string[]
  services?: ReadonlyMap<string, string>
  names: string[]
  launches: ApprovedLaunch[]
  valid(): boolean
  recheck(): Promise<boolean>
  previous?: ActiveWorkspace
  eligible?(names: string[]): boolean
  changed?(): void
}

const maxParallelStarts = 4

export function formatServices(services: ReadonlyMap<string, string>) {
  const rows = [...services].map(([name, status]) => name + '  ' + status)
  return rows.length ? '\nMCP\n' + rows.join('\n') : ''
}

// Only the owner may release the mask. A failed connection must not expose its global namesake.
export async function activate(agent: Agent, plan: Activation, signal: AbortSignal,
  publish: (state: ActiveWorkspace) => void, reserved?: AbortSignal): Promise<string> {
  async function mount(maintenance: AbortSignal) {
    const lifetime = new AbortController()
    const cancellation = AbortSignal.any([signal, maintenance, lifetime.signal])
    async function fresh(attempt = cancellation) {
      if (attempt.aborted || !plan.valid()) return false
      return await plan.recheck() && !attempt.aborted && plan.valid()
    }
    if (!await fresh()) throw new Error('Stale workspace plan')
    if (plan.previous) {
      await plan.previous.suspend()
      if (!await fresh()) throw new Error('Stale workspace plan')
    }
    const eligible = () => plan.eligible?.(plan.names) ?? true
    if (!(plan.previous ? plan.previous.checkInherited(eligible) : eligible())) {
      throw new Error('Restricted tool namespace')
    }
    const valid = () => !lifetime.signal.aborted && plan.valid()
    const names = new Set(plan.names)
    const mask = names.size ? isolateServers(agent, names, valid) : undefined
    let modelStatus: ModelStatus | undefined
    const clients = new Map<string, () => Promise<void>>()
    const services = new Map(plan.services)
    const failures = new Map<string, string>()
    for (const { name } of plan.launches) services.set(name, 'queued')
    let closing: Promise<void> | undefined
    let releasing: Promise<void> | undefined
    let starting = true
    const state: ActiveWorkspace = {
      names,
      checkInherited: mask?.checkInherited ?? (check => check()),
      canRetry: () => valid() && failures.size > 0 && !starting,
      async retry(request, target) {
        const stale = 'Workspace changed. Use /workspace-config reload.'
        if (!valid()) return stale
        const selected = plan.launches.filter(({ name }) => failures.has(name) && (!target || name === target))
        if (!selected.length) return target ? 'No failed project MCP with that name.' : 'No failed project MCP servers.'
        if (starting || agent.status !== 'idle') return 'Workspace busy. Retry when idle.'
        return agent.runMaintenance(async maintenance => {
          const attempt = AbortSignal.any([request, maintenance, lifetime.signal])
          if (!await fresh(attempt)) return stale
          // Only release failed clients. Keep the mask and every healthy binding in place.
          await Promise.all(selected.map(({ name }) => clients.get(name)?.()))
          if (!await fresh(attempt)) return stale
          if (!state.checkInherited(() => plan.eligible?.(selected.map(item => item.name)) ?? true)) {
            return 'Restricted tool namespace. Nothing started.'
          }
          starting = true
          plan.changed?.()
          try {
            await startClients(selected, attempt)
            if (!await fresh(attempt)) return stale
          } finally {
            starting = false
            plan.changed?.()
          }
          return state.status()
        })
      },
      valid,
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
      status() {
        if (!valid()) return 'suspended. Previous access is blocked.'
        const alerts = [...failures.values()].join('')
        if (starting) return 'starting' + alerts
        const connected = plan.launches.filter(item => mask?.ready(item.name)).length
        const phase = plan.issues?.length || modelStatus === 'unavailable' || connected < plan.launches.length
          ? 'degraded' : 'ready'
        const model = modelStatus === 'workspace' && plan.model && !matchesModel(agent, plan.model)
          ? 'session' : modelStatus
        return phase + ' connected=' + connected + ' disabled=' + (plan.names.length - plan.launches.length) +
          (model ? ' model=' + model : '') + alerts + (plan.issues?.length ? '. ' + plan.issues.join('. ') : '')
      },
      details: () => valid() ? formatServices(services) : '',
    }
    async function startClients(launches: ApprovedLaunch[], attempt: AbortSignal) {
      async function connect(launch: ApprovedLaunch) {
        if (!mask) throw new Error('Missing MCP isolation')
        if (!await fresh(attempt)) throw new Error('Stale workspace plan')
        const started = performance.now()
        const { name, timeouts: { startupTimeoutMs } } = launch
        services.set(name, 'starting')
        const elapsed = () => Math.round(performance.now() - started) + ' ms'
        let disposal: Promise<void> | undefined
        const close = () => disposal ??= client.dispose().then(() => {
          if (clients.get(name) === close) clients.delete(name)
        })
        function failed(reason: 'timeout' | 'failed' | 'disconnected') {
          const limit = reason === 'timeout' ? ' (' + startupTimeoutMs + ' ms)' : ''
          failures.set(name, '. MCP ' + reason + ': ' + name + limit)
          services.set(name, reason === 'timeout'
            ? 'timeout  ' + startupTimeoutMs + ' ms limit  ' + elapsed() + ' elapsed'
            : reason === 'failed' ? 'startup failed  ' + elapsed() : 'disconnected')
          plan.changed?.()
        }
        const client = createScopedClient(agent, launch, attempt, status => {
          mask.bind(launch.name, status)
          failures.delete(name)
          services.set(name, 'ready  ' + elapsed())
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
          if (services.get(name) === 'starting') failed('failed')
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
      if (plan.previous) {
        await plan.previous.stop()
        // Retries retain the live plan, not the chain of earlier reloads.
        plan.previous = undefined
        mask?.refresh()
      }
      // Web shows the session model while MCP clients are still starting.
      if (plan.model) {
        if (!await fresh()) throw new Error('Stale workspace plan')
        modelStatus = await applyDefaultModel(agent, plan.model, cancellation, valid)
      }
      await startClients(plan.launches, cancellation)
      if (signal.aborted) throw new Error('Activation cancelled')
      if (maintenance.aborted) throw new Error(maintenance.reason?.kind === 'disposed' ? 'Agent disposed' : 'Agent interrupted')
      if (lifetime.signal.aborted) throw new Error('Access withdrawn')
      if (!await fresh()) throw new Error('Stale workspace plan')
      starting = false
      return state.status()
    } catch (error) {
      await state.suspend()
      throw error
    }
  }
  return reserved ? mount(reserved) : agent.runMaintenance(mount)
}
