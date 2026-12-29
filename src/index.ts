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
import { PatchError, planServers, readSnapshot, type Action, type PatchIdentity } from './config.js'
import { applyingWorkspaceModel } from './model.js'
import { saveWorkspaceModel } from './model-sync.js'
import { activate, formatServices, type ActiveWorkspace } from './activation.js'
import { isMcpTool } from './isolation.js'
import { PolicyError, resolveLaunch, unchanged, type ProgramRule } from './review.js'
import { fingerprint, TrustStore, type WorkspaceOwner } from './trust.js'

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

interface Observation {
  id: number
  pending?: Promise<void>
  preparing?: Promise<void>
  dirty: boolean
  state?: string
  active?: ActiveWorkspace
  snapshot?: PatchIdentity
  saveError?: string
  workspace?: string
  task?: Promise<string>
  outcome?: string
  operation?: AbortController
  detach?: () => void
  commands?: Context['commands']
  menu?: { description: string, dispose: () => void }
}

interface WorkspaceOperation {
  action?: 'auto' | 'enable' | 'reload' | 'retry'
  signal?: AbortSignal
  target?: string
  reserved?: AbortSignal
}

function summarize(actions: Iterable<Action>): string {
  const counts = { inherit: 0, replace: 0, disable: 0, add: 0, inactive: 0 }
  for (const action of actions) counts[action]++
  return Object.entries(counts).map(([action, count]) => action + '=' + count).join(' ')
}

function describeServices(plan: ReadonlyMap<string, Action>, skipped: ReadonlySet<string>) {
  const services = new Map<string, string>()
  for (const [name, action] of plan) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(name)) continue
    if (skipped.has(name)) services.set(name, 'blocked')
    else if (action === 'inherit') services.set(name, 'inherited')
    else if (action === 'disable' || action === 'inactive') services.set(name, 'disabled')
  }
  return services
}

function inspectionError(error: unknown) {
  return 'inspection-failed: ' + (error instanceof PatchError ? error.message : 'Workspace file or state unavailable')
}

export function apply(ctx: Context, config: Config = {}): void {
  const live = new Map<Agent, Observation>()
  const saves = new Map<string, Promise<void>>()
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
    const status = entry.active?.status() ?? entry.outcome ?? entry.state ?? 'checking'
    const detail = entry.active && !entry.active.valid() && entry.state?.startsWith('inspection-failed')
      ? ' ' + entry.state : ''
    const description = 'Workspace ' + status + detail + (entry.saveError ? '. ' + entry.saveError : '')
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
    entry.operation?.abort()
    const state = entry.active
    if (!state) return
    await state.stop()
    if (entry.active === state) {
      entry.active = undefined
      entry.snapshot = undefined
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

  ctx.on('session/event', (session, event) => {
    if (event.type !== 'model/selection' || config.syncModel === false) return
    const agent = ctx.agents.get(session.id)
    if (!agent || agent.session !== session || applyingWorkspaceModel(agent)) return
    const entry = live.get(agent)
    const owner = resolveOwner(agent)
    const profile = ctx.get('profileContext')
    if (!entry || !owner || profile?.name !== 'web' || profile.home === join(owner.root, '.dsh') ||
        session.header.cwd !== owner.root || session.header.origin || session.header.delegationDepth) return
    const allowed = () => {
      const latest = resolveOwner(agent)
      const policy = agent.ctx.get('execHostPolicy')
      return current(agent, entry) && latest?.id === owner.id && latest.environment === owner.environment &&
        latest.root === owner.root && (!policy || policy.currentHost(session).kind === 'local') &&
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

  async function applySettings(agent: Agent, entry: Observation, signal: AbortSignal,
    action: 'auto' | 'enable' | 'reload', reserved?: AbortSignal) {
    const owner = resolveOwner(agent)
    const profile = ctx.get('profileContext')
    const { header } = agent.session
    if (!owner || !profile || header.cwd !== owner.root || header.origin || header.delegationDepth ||
        profile.home === join(owner.root, '.dsh') || await realpath(owner.root) !== owner.root) {
      return 'No eligible workspace.'
    }
    await saves.get(owner.root)
    const snapshot = await readSnapshot(owner.root)
    const { model } = snapshot
    if (!model && !snapshot.servers.length && action === 'auto') return 'defaults'
    const store = storeFor(owner)
    const revoked = store.read() === 'revoked'
    if (revoked && action !== 'enable') return 'revoked'
    if (!revoked && action === 'enable') return 'Workspace already enabled.' +
      (entry.active?.canRetry() ? ' Use /workspace-config retry for failed MCP servers.' : '')
    const resume = () => {
      store.write('enabled')
      for (const [other, sibling] of live) {
        if (other !== agent && resolveOwner(other)?.id === owner.id) schedule(other)
      }
    }
    if (!model && !snapshot.servers.length) {
      if (signal.aborted || !current(agent, entry) || resolveOwner(agent)?.id !== owner.id) return 'Workspace changed.'
      if (revoked) resume()
      if (entry.active) {
        await entry.active.stop()
        entry.active = undefined
        entry.snapshot = undefined
      }
      return 'defaults'
    }
    const host = snapshot.servers.length ? ctx.mcpManager.list().filter(s => s.configured) : []
    const plan = planServers(snapshot.servers, new Set(host.map(s => s.name)))
    const names = snapshot.servers.map(server => server.name).filter(name => plan.get(name) !== 'inactive')
    if (!names.length && !model) return snapshot.issues?.join('. ') ?? 'No applicable workspace servers.'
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
    const enabled = snapshot.servers.filter(server => server.enabled)
    const resolve = () => Promise.all(enabled.map(async (server, index) => {
      try {
        return await resolveLaunch(owner.root, server, config.programs, profile.home)
      } catch (error) {
        const reason = error instanceof PolicyError ? error.message : 'Executable unavailable'
        return { blocked: server.name, issue: 'MCP ' + (index + 1) + ' (' + server.name + ') blocked by Host policy: ' + reason }
      }
    }))
    const results = await resolve()
    const launches = results.filter(item => 'executable' in item)
    const blocked = results.filter(item => 'blocked' in item)
    const issues = [...(snapshot.issues ?? []), ...blocked.map(item => item.issue)]
    const skipped = new Set(blocked.map(item => item.blocked))
    // Keep earlier masks on a failed replacement. Never start a skipped command.
    const applied = names.filter(name => !skipped.has(name) || entry.active?.names.has(name))
    if (snapshot.issues && entry.active) {
      for (const name of entry.active.names) {
        if (applied.includes(name)) continue
        applied.push(name)
        skipped.add(name)
      }
    }
    if (!applied.length && !model) return issues.join('. ') + '. Nothing started.'
    if (!entry.active && !eligible(agent, applied)) return 'Ambiguous or restricted tool namespace. Nothing started.'
    if (skipped.size) issues.push('Skipped servers keep previous restrictions or Host defaults')
    const recheck = async () => valid() && (!!entry.active || eligible(agent, applied)) &&
      (await readSnapshot(owner.root)).revision === snapshot.revision &&
      JSON.stringify(await resolve()) === JSON.stringify(results)
    if (!await recheck() || signal.aborted) return 'Workspace changed. Nothing started.'
    if (action === 'enable' && store.read() === 'revoked') resume()
    const authorized = () => {
      try {
        return valid() && store.read() !== 'revoked' && launches.every(unchanged)
      } catch {
        return false
      }
    }
    entry.outcome = 'starting'
    refreshMenu(agent, entry)
    if (!reserved) await agent.whenIdle()
    if (signal.aborted || !authorized()) return 'Workspace changed. Nothing started.'
    const result = await activate(agent, {
      names: applied, launches, model, issues, valid: authorized, recheck,
      services: describeServices(plan, skipped),
      changed: () => refreshMenu(agent, entry),
      previous: entry.active, eligible: names => eligible(agent, names),
    }, signal, state => {
      entry.active = state
      entry.snapshot = snapshot
      refreshMenu(agent, entry)
    }, reserved)
    trace(result.split('. ', 1)[0]!, entry.id)
    return result
  }

  function start(agent: Agent, entry: Observation,
    { action = 'auto', signal, target, reserved }: WorkspaceOperation = {}) {
    if (entry.task) return action === 'auto' ? entry.task : Promise.resolve('Workspace busy. Retry when idle.')
    if (action === 'auto' && entry.active?.valid()) {
      return Promise.resolve(entry.active.status())
    }
    const operation = new AbortController()
    entry.operation = operation
    entry.workspace = resolveOwner(agent)?.id
    if (action !== 'retry' && (!entry.outcome || signal)) entry.outcome = 'checking'
    const external = signal ?? reserved
    const cancelled = external ? AbortSignal.any([external, operation.signal]) : operation.signal
    const task = action === 'retry'
      ? entry.active?.retry(cancelled, target) ?? Promise.resolve('No active project MCP servers.')
      : applySettings(agent, entry, cancelled, action, reserved)
    entry.task = task
      .catch(error => error instanceof PatchError ? inspectionError(error) : 'Workspace operation failed. Check status before continuing.')
      .then(result => {
        if (action !== 'retry' && !cancelled.aborted && current(agent, entry)) {
          entry.outcome = result
          if (!entry.active && result !== 'revoked') trace('inactive', entry.id)
        }
        return result
      }).finally(() => {
        entry.task = undefined
        entry.operation = undefined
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
    await saves.get(owner.root)
    const { servers, revision, model } = await readSnapshot(owner.root)
    if (!current(agent, entry)) return 'stale'
    const latest = resolveOwner(agent)
    if (latest?.id !== owner.id || latest.environment !== owner.environment || latest.root !== owner.root) return 'stale'
    if (entry.active && entry.snapshot?.revision !== revision && !entry.active.valid()) await entry.active.suspend()
    if (!servers.length && !model) {
      if (entry.active && !entry.task && agent.status === 'idle') await release(entry)
      return 'defaults'
    }
    const inherited = new Set(servers.length
      ? ctx.mcpManager.list().filter(server => server.configured).map(server => server.name) : [])
    const actions = planServers(servers, inherited)
    if (agent.status === 'idle' && ctx.get('profileContext')?.name === 'web' &&
        !entry.active?.valid() && !entry.task && !entry.preparing) {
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
        const state = await inspect(agent, entry).catch(inspectionError)
        if (state.startsWith('inspection-failed') && entry.active) await entry.active.suspend()
        if (!current(agent, entry) || entry.dirty || state === entry.state) continue
        entry.state = state
        trace(state, entry.id)
        if (state.startsWith('inspection-failed')) ctx.logger.warn('Workspace inspection failed. Check /workspace-config.')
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
  const command: CommandDefinition = {
    name: 'workspace-config',
    description: 'Inspect workspace settings, retry failed MCP servers, reload, enable or pause',
    input: { hint: '[retry [server]|reload|enable|revoke]' },
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      const entry = live.get(agent)
      if (!entry || !current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
      const action = rawInput?.trim()
      try {
        if (action === 'revoke') {
          await withdraw(agent)
          return { kind: 'success', text: 'Workspace settings revoked. Host MCP defaults restored. Recorded session models are retained.' }
        }
        const retry = action?.match(/^retry(?:\s+([A-Za-z0-9_-]{1,32}))?$/)
        if (action === 'enable' || action === 'reload' || retry) {
          await entry.preparing
          if (!current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
          const result = await start(agent, entry, {
            action: action === 'enable' || action === 'reload' ? action : 'retry',
            signal, target: retry?.[1],
          })
          return { kind: 'success', text: result + (entry.active?.details() ?? '') }
        }
        if (action) return { kind: 'error', text: 'Usage: /workspace-config [retry [server]|reload|enable|revoke]' }
      } catch {
        return { kind: 'error', text: 'Workspace operation failed. Check status before continuing.' }
      }
      schedule(agent)
      await entry.pending
      if (!current(agent, entry)) return { kind: 'error', text: 'Agent unavailable.' }
      const status = entry.active?.status() ?? entry.state ?? 'pending'
      const detail = entry.active && entry.state?.startsWith('inspection-failed') ? entry.state
        : entry.outcome && !entry.active?.valid() ? entry.outcome : ''
      const retry = !entry.task && entry.active?.canRetry()
      let report = entry.active?.details() ?? ''
      if (!report && (entry.active?.valid() || entry.state === 'defaults')) {
        const inherited = new Set(ctx.mcpManager.list().filter(server => server.configured).map(server => server.name))
        report = formatServices(describeServices(planServers([], inherited), new Set()))
      }
      return {
        kind: 'success',
        text: 'Workspace settings: ' + [status, detail, entry.saveError,
          !entry.active && entry.state !== 'defaults' && 'Host defaults may apply',
          retry && 'Use /workspace-config retry for failed MCP servers',
        ].filter(Boolean).map(part => String(part).replace(/\.$/, '')).join('. ') + report,
      }
    },
  }
  ctx.commands.register(command)
  trace('loaded')
  for (const agent of ctx.agents.list()) attach(agent)
}
