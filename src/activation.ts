import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'
import { applyDefaultModel, matchesModel, type ModelStatus } from './model.js'
import { isolateServers } from './isolation.js'
import { createScopedClient, type ApprovedLaunch } from './scoped-client.js'

export interface ActiveWorkspace {
  names: ReadonlySet<string>
  pending: boolean
  checkInherited(check: () => boolean): boolean
  degraded(): boolean
  stop(): Promise<void>
  suspend(): Promise<void>
  valid(): boolean
  status(): string
  revision: string
}

export interface Activation {
  model?: ModelSelection
  revision: string
  names: string[]
  launches: ApprovedLaunch[]
  valid(): boolean
  recheck(): Promise<boolean>
  previous?: ActiveWorkspace
  eligible?(): boolean
  pending?: boolean
  disconnected?(): void
}

// Only the owner may release the mask. A failed connection must not expose its global namesake.
export async function activate(agent: Agent, plan: Activation, signal: AbortSignal,
  publish: (state: ActiveWorkspace) => void, reserved?: AbortSignal): Promise<string> {
  async function mount(maintenance: AbortSignal) {
    const lifetime = new AbortController()
    const cancellation = AbortSignal.any([signal, maintenance, lifetime.signal])
    async function fresh() {
      if (cancellation.aborted || !plan.valid()) return false
      return await plan.recheck() && !cancellation.aborted && plan.valid()
    }
    if (!await fresh()) throw new Error('Stale review')
    if (plan.previous) {
      await plan.previous.suspend()
      if (!await fresh()) throw new Error('Stale review')
    }
    if (plan.eligible && !(plan.previous ? plan.previous.checkInherited(plan.eligible) : plan.eligible())) {
      throw new Error('Restricted tool namespace')
    }
    const valid = () => !lifetime.signal.aborted && plan.valid()
    const names = new Set(plan.names)
    const mask = names.size ? isolateServers(agent, names, valid) : undefined
    let modelStatus: ModelStatus | undefined
    const clients = new Set<ReturnType<typeof createScopedClient>>()
    let closing: Promise<void> | undefined
    let releasing: Promise<void> | undefined
    let starting = true
    const state: ActiveWorkspace = {
      names,
      pending: !!plan.pending,
      checkInherited: mask?.checkInherited ?? (check => check()),
      degraded: () => !starting && (modelStatus === 'unavailable' || plan.launches.some(item => !mask?.ready(item.name))),
      revision: plan.revision,
      valid,
      suspend() {
        lifetime.abort()
        return closing ??= (async () => {
          const results = await Promise.allSettled([...clients].map(client => client.dispose()))
          if (results.some(result => result.status === 'rejected')) throw new Error('Cleanup unconfirmed')
        })()
      },
      stop() {
        return releasing ??= state.suspend().then(() => mask?.dispose())
      },
      status() {
        if (!valid()) return 'suspended. Previous access is blocked.'
        if (starting) return 'starting'
        if (plan.pending) return 'plan-only blocked=' + names.size
        const connected = plan.launches.filter(item => mask?.ready(item.name)).length
        const phase = state.degraded() ? 'degraded' : 'ready'
        const model = modelStatus === 'workspace' && plan.model && !matchesModel(agent, plan.model)
          ? 'session' : modelStatus
        return phase + ' connected=' + connected + ' disabled=' + (plan.names.length - plan.launches.length) +
          (model ? ' model=' + model : '')
      },
    }
    publish(state)
    try {
      if (plan.previous) {
        await plan.previous.stop()
        mask?.refresh()
      }
      for (const launch of plan.launches) {
        if (!mask) throw new Error('Missing MCP isolation')
        if (!await fresh()) throw new Error('Stale review')
        const client = createScopedClient(agent, launch, cancellation, status => {
          mask.bind(launch.name, status)
          // With reconnect off, DSH retains disconnected definitions until the owner disposes them.
          status.onChange(next => {
            if (next.state !== 'failed' || lifetime.signal.aborted) return
            queueMicrotask(() => {
              void client.dispose().catch(() => agent.ctx.logger.warn('Disconnected MCP cleanup unconfirmed'))
              plan.disconnected?.()
            })
          })
        })
        clients.add(client)
        try {
          await client.await()
        } catch {
          await client.dispose()
          clients.delete(client)
        }
      }
      if (signal.aborted) throw new Error('Review cancelled')
      if (maintenance.aborted) throw new Error(maintenance.reason?.kind === 'disposed' ? 'Agent disposed' : 'Agent interrupted')
      if (lifetime.signal.aborted) throw new Error('Access withdrawn')
      if (!await fresh()) throw new Error('Stale review')
      if (plan.model) modelStatus = await applyDefaultModel(agent, plan.model, cancellation, valid)
      starting = false
      return state.status()
    } catch (error) {
      await state.suspend()
      throw error
    }
  }
  return reserved ? mount(reserved) : agent.runMaintenance(mount)
}
