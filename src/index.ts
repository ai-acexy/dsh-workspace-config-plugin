import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-exec-host-policy'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import type {} from '@deepseek-ai/dsh-storage-domain'
import type {} from '@deepseek-ai/dsh-workspace'
import { realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { planServers, readSnapshot, type Action } from './config.js'
import { activate, type ActiveWorkspace } from './activation.js'
import { isMcpTool } from './isolation.js'
import { confirmLaunch, resolveLaunch, unchanged, type ProgramRule } from './review.js'
import { fingerprint, TrustStore, WorkspaceTrust, type WorkspaceOwner } from './trust.js'

export const name = 'workspace-config'
export const inject = [
  'agents', 'workspaceRegistry', 'mcpManager', 'commands', 'tools', 'systemPrompt', 'agentPresets',
  'llm', 'sessionProjections',
]

export interface Config {
  debug?: boolean
  programs?: ProgramRule[]
}

interface Observation {
  id: number
  pending?: Promise<void>
  preparing?: Promise<void>
  dirty: boolean
  state?: string
  active?: ActiveWorkspace
  workspace?: string
  task?: Promise<string>
  outcome?: string
  review?: AbortController
  detach?: () => void
  commands?: Context['commands']
  menu?: { description: string, dispose: () => void }
}

function summarize(actions: Iterable<Action>): string {
  const counts = { inherit: 0, replace: 0, disable: 0, add: 0, inactive: 0 }
  for (const action of actions) counts[action]++
  return Object.entries(counts).map(([action, count]) => action + '=' + count).join(' ')
}

export function apply(ctx: Context, config: Config = {}): void {
  const live = new Map<Agent, Observation>()
  const trust = new WorkspaceTrust()
  let nextId = 0
  let sequence = 0
  let stopping = false
  function trace(event: string, id = 0) {
    if (config.debug === true) console.info(`workspace-config seq=${++sequence} agent=${id} ${event}`)
  }

  function current(agent: Agent, entry: Observation) {
    return !stopping && live.get(agent) === entry && ctx.agents.get(agent.session.id) === agent
  }

  // Web hides the transcript on a blank session. Show the state in its scoped slash menu too.
  function refreshMenu(agent: Agent, entry: Observation) {
    if (!entry.commands || !current(agent, entry)) return
    const status = entry.outcome?.startsWith('Awaiting') ? entry.outcome
      : entry.active?.status() ?? entry.outcome ?? entry.state ?? 'checking'
    const description = 'Workspace ' + status
    if (entry.menu?.description === description) return
    try {
      entry.menu?.dispose()
      entry.menu = undefined
      const dispose = entry.commands.register({ ...command, description })
      entry.menu = { description, dispose }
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
    entry.review?.abort()
    const state = entry.active
    if (!state) return
    await state.stop()
    if (entry.active === state) {
      entry.active = undefined
      trace('released', entry.id)
    }
  }

  function hostVersion() {
    return JSON.stringify(ctx.mcpManager.list().filter(s => s.configured).map(({ name, status }) =>
      [name, status.state, status.state === 'connected' ? status.connectedAt : null]))
  }

  function storeFor(owner: WorkspaceOwner) {
    const profile = ctx.get('profileContext')
    if (!profile?.dir || profile.name !== 'web') throw new Error('Web profile unavailable')
    return new TrustStore(profile.dir, owner)
  }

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

  function eligible(agent: Agent, names: string[]) {
    if (!names.length) return true
    const host = ctx.mcpManager.list().filter(s => s.configured)
    const visible = ctx.tools.getAll(agent)
    if (visible.some(tool => tool.name === 'run_code')) return false
    return names.every(name => {
      const tools = visible.filter(tool => tool.name.startsWith('mcp__' + name + '__'))
      const global = host.find(item => item.name === name)
      return !name.includes('__') && !host.some(other => other.name.startsWith(name + '__')) &&
        tools.every(tool => ctx.tools.getRegistration(tool.name, agent) === ctx.tools.getRegistration(tool.name)) &&
        (global ? global.status.state === 'connected' && global.status.toolCount === tools.length : !tools.length)
    })
  }

  async function enable(agent: Agent, entry: Observation, signal: AbortSignal, explicit: boolean, reserved?: AbortSignal) {
    const owner = resolveOwner(agent)
    const profile = ctx.get('profileContext')
    const { header } = agent.session
    if (!owner || !profile || header.cwd !== owner.root || header.origin || header.delegationDepth ||
        profile.home === join(owner.root, '.dsh') || await realpath(owner.root) !== owner.root) {
      return 'No eligible workspace.'
    }
    const snapshot = await readSnapshot(owner.root)
    const { model } = snapshot
    if (!model && !snapshot.servers.length) return 'defaults'
    const store = storeFor(owner)
    if (store.read() === 'revoked' && !explicit) return 'revoked'
    const host = snapshot.servers.length ? ctx.mcpManager.list().filter(s => s.configured) : []
    const plan = planServers(snapshot.servers, new Set(host.map(s => s.name)))
    const names = snapshot.servers.map(server => server.name).filter(name => plan.get(name) !== 'inactive')
    if (!names.length && !model) return 'No applicable workspace servers.'
    const version = snapshot.servers.length ? hostVersion() : undefined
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
        (!execution || execution.currentHost(agent.session).kind === 'local') &&
        ctx.agentPresets.composedPreset(agent.ctx) === 'standard' && policyKey() === policy &&
        (version === undefined || hostVersion() === version) && snapshot.unchanged()
    }
    if (!valid() || signal.aborted) return 'Workspace policy or ownership unavailable.'
    const previous = entry.active
    const enabled = snapshot.servers.filter(server => server.enabled)
    const disabled = names.filter(name => plan.get(name) === 'disable')
    // A disabled service needs no launch approval. Preserve older blocks until
    // the complete replacement plan has passed review and policy checks.
    if ((enabled.length || model) && disabled.some(name => !previous?.names.has(name))) {
      if (!previous && !eligible(agent, disabled)) return 'Ambiguous or restricted tool namespace. Nothing started.'
      if (!reserved) await agent.whenIdle()
      await activate(agent, {
        names: [...new Set([...(previous?.names ?? []), ...disabled])],
        launches: [], revision: snapshot.revision, previous, pending: true,
        valid, recheck: async () => (await readSnapshot(owner.root)).revision === snapshot.revision,
        eligible: () => eligible(agent, disabled),
      }, signal, state => { entry.active = state }, reserved)
      if (!valid() || signal.aborted) return 'Review expired. Nothing started.'
      refreshMenu(agent, entry)
    }
    if (!entry.active && !eligible(agent, names)) return 'Ambiguous or restricted tool namespace. Nothing started.'
    const resolve = () => Promise.all(enabled.map(server =>
      resolveLaunch(owner.root, server, config.programs, profile.home)))
    const launches = await resolve().catch(() => undefined)
    if (!launches) return 'Program unavailable or blocked by Host policy. Nothing started.'
    const actions = [...plan].sort(([a], [b]) => a.localeCompare(b))
    const key = fingerprint({ owner, policy, revision: snapshot.revision, actions, launches, model })
    const recheck = async () => valid() && !signal.aborted && (!!entry.active || eligible(agent, names)) &&
      (await readSnapshot(owner.root)).revision === snapshot.revision &&
      JSON.stringify(await resolve()) === JSON.stringify(launches)
    const requiresTrust = !!model || launches.length > 0
    if (requiresTrust) {
      // Only reuse an existing decision during attachment. Never hold maintenance for terminal input.
      if (reserved && store.read() !== key) return 'Awaiting workspace trust on the Host terminal'
      let reviewed = false
      const approved = await trust.authorize({
        store, key, explicit, signal, current: recheck,
        confirm: (input = process.stdin, output = process.stdout) => {
          reviewed = true
          entry.outcome = 'Awaiting workspace trust on the Host terminal'
          refreshMenu(agent, entry)
          return confirmLaunch(owner, launches, actions.map(([name, action]) => name + ' ' + action),
            signal, input, output, model)
        },
      })
      if (!approved) return 'Host approval unavailable or denied.'
      if (reviewed) {
        for (const [other, sibling] of live) {
          if (other !== agent && sibling.workspace === owner.id) schedule(other)
        }
      }
    }
    if (!await recheck() || signal.aborted) return 'Review expired. Nothing started.'
    if (!requiresTrust && explicit && store.read() === 'revoked') store.write(key)
    const authorized = () => {
      try {
        const saved = store.read()
        return valid() && (requiresTrust ? saved === key : saved !== 'revoked') && launches.every(unchanged)
      } catch {
        return false
      }
    }
    entry.outcome = 'starting'
    refreshMenu(agent, entry)
    if (!reserved) await agent.whenIdle()
    if (signal.aborted || !authorized()) return 'Review expired. Nothing started.'
    const result = await activate(agent, {
      names, revision: snapshot.revision, launches, model, valid: authorized, recheck,
      disconnected: () => refreshMenu(agent, entry),
      previous: entry.active, eligible: () => eligible(agent, names),
    }, signal, state => {
      entry.active = state
    }, reserved)
    trace(result, entry.id)
    return result
  }

  function start(agent: Agent, entry: Observation, signal?: AbortSignal, reserved?: AbortSignal) {
    if (entry.task) return entry.task
    if (entry.active?.valid() && !entry.active.pending && !(signal && entry.active.degraded())) {
      return Promise.resolve(entry.active.status())
    }
    const review = new AbortController()
    entry.review = review
    entry.workspace = resolveOwner(agent)?.id
    if (!entry.outcome || signal) entry.outcome = 'checking'
    const external = signal ?? reserved
    const cancelled = external ? AbortSignal.any([external, review.signal]) : review.signal
    entry.task = enable(agent, entry, cancelled, !!signal, reserved)
      .catch(() => 'Workspace operation failed. Check status before continuing.')
      .then(result => {
        if (!cancelled.aborted && current(agent, entry)) {
          entry.outcome = result
          if (!entry.active && result !== 'revoked') trace('inactive', entry.id)
        }
        return result
      }).finally(() => {
        entry.task = undefined
        entry.review = undefined
        refreshMenu(agent, entry)
      })
    return entry.task
  }

  async function inspect(agent: Agent, entry: Observation): Promise<string> {
    const { header } = agent.session
    if (header.origin === 'subagent' || header.origin === 'side' || header.delegationDepth) return 'ineligible'
    const owner = resolveOwner(agent)
    if (!owner) return 'pending-attachment'
    if (!header.cwd || header.cwd !== owner.root) return 'root-mismatch'
    if (ctx.get('profileContext')?.home === join(owner.root, '.dsh')) return 'host-home'
    const policy = agent.ctx.get('execHostPolicy')
    if (policy && policy.currentHost(agent.session).kind !== 'local') return 'remote'
    if (await realpath(owner.root) !== owner.root || !current(agent, entry)) return 'stale'
    const { servers, revision, model } = await readSnapshot(owner.root)
    if (!current(agent, entry)) return 'stale'
    const latest = resolveOwner(agent)
    if (latest?.id !== owner.id || latest.environment !== owner.environment || latest.root !== owner.root) return 'stale'
    if (entry.active && entry.active.revision !== revision) await entry.active.suspend()
    if (!servers.length && !model) return 'defaults'
    const inherited = new Set(servers.length
      ? ctx.mcpManager.list().filter(server => server.configured).map(server => server.name) : [])
    const actions = planServers(servers, inherited)
    if (agent.status === 'idle' && ctx.get('profileContext')?.name === 'web' &&
        (!entry.active?.valid() || entry.active.pending) && !entry.task && !entry.preparing) {
      if (storeFor(owner).read() === 'revoked') entry.outcome = 'revoked'
      else void start(agent, entry)
    }
    return 'plan-only ' + summarize(actions.values()) + (model ? ' model=requested' : '')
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
        const state = await inspect(agent, entry).catch(() => 'inspection-failed')
        if (state === 'inspection-failed' && entry.active) await entry.active.suspend()
        if (!current(agent, entry) || entry.dirty || state === entry.state) continue
        entry.state = state
        trace(state, entry.id)
        if (state === 'inspection-failed') ctx.logger.warn('Workspace inspection failed. Check /workspace-config.')
        if (!state.startsWith('plan-only')) entry.outcome = undefined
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
    const menu = ctx.get('profileContext')?.name === 'web' && agent.ctx.inject(['commands'], scoped => {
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
    const work = [...live.values()].flatMap(entry => [entry.pending, entry.preparing, release(entry)])
    for (const entry of live.values()) entry.detach?.()
    live.clear()
    await Promise.allSettled(work)
    trace('unloaded')
  })
  ctx.on('session/created', () => { trace('session-created') })
  ctx.on('agent/created', ({ agent }) => { attach(agent) })
  ctx.on('domain/changed', ({ domain, value }) => {
    if (domain !== 'workspace') return
    trace('workspace-changed')
    // A durable membership update can precede registry visibility. Reserve the idle
    // Agent now so that DSH queues an immediate followup behind trusted setup.
    if (value && typeof value === 'object' && 'sessionIds' in value && Array.isArray(value.sessionIds) &&
        ctx.get('profileContext')?.name === 'web') {
      const sessions = new Set(value.sessionIds)
      for (const [agent, entry] of live) {
        if (!sessions.has(agent.session.id) || entry.workspace || entry.preparing || entry.task ||
            agent.status !== 'idle' || !current(agent, entry)) continue
        try {
          entry.preparing = agent.runMaintenance(async reserved => {
            await new Promise<void>(resolve => setImmediate(resolve))
            if (reserved.aborted || !current(agent, entry) || !resolveOwner(agent)) return
            await start(agent, entry, undefined, reserved)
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
  const command: CommandDefinition = {
    name: 'workspace-config',
    description: 'Inspect workspace settings, retry Host review, or revoke trust for all workspace Agents',
    input: { hint: '[enable|revoke]' },
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      const entry = live.get(agent)
      if (!entry || !current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
      const action = rawInput?.trim()
      try {
        if (action === 'revoke') {
          await withdraw(agent)
          return { kind: 'success', text: 'Workspace trust revoked. Host MCP defaults restored. Recorded session models are retained.' }
        }
        if (action === 'enable') {
          await entry.preparing
          return { kind: 'success', text: await start(agent, entry, signal) }
        }
        if (action) return { kind: 'error', text: 'Usage: /workspace-config [enable|revoke]' }
      } catch {
        return { kind: 'error', text: 'Workspace operation failed. Check status before continuing.' }
      }
      schedule(agent)
      await entry.pending
      if (!current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
      const status = entry.active?.status() ?? entry.state ?? 'pending'
      const detail = entry.outcome && (!entry.active?.valid() || entry.active.pending) ? entry.outcome : ''
      const retry = !entry.task && (entry.active?.degraded() || (entry.state?.startsWith('plan-only') && detail))
      return {
        kind: 'success',
        text: 'Workspace settings: ' + [status, detail,
          (!entry.active || entry.active.pending) && entry.state !== 'defaults' && 'Host defaults may apply',
          retry && 'Use /workspace-config enable to retry',
        ].filter(Boolean).map(part => String(part).replace(/\.$/, '')).join('. '),
      }
    },
  }
  ctx.commands.register(command)
  trace('loaded')
  for (const agent of ctx.agents.list()) attach(agent)
}
