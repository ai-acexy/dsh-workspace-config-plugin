import type { Agent } from '@deepseek-ai/dsh-agent'
import type { McpConnectionStatusHandle } from '@deepseek-ai/dsh-mcp-client'
import { bindScopeParent, scopeOf } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-tools'

export const resourceTools: ReadonlySet<string> = new Set([
  'list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource',
])

export function isMcpTool(name: string): boolean {
  return name.startsWith('mcp__') || resourceTools.has(name)
}

// DSH 0.4.0-rc.2 exposes one aggregate section, without a per-provider filter.
// Only accept its full format. A changed prefix may itself contain server names.
const catalogPrefix = '## MCP resource servers\n\nUse list_mcp_resources, list_mcp_resource_templates, ' +
  'or read_mcp_resource with one of these names as the server argument: '

export function createCatalogFilter(warn: (message: string) => void) {
  let reported = false
  return (text: string, hidden: ReadonlySet<string>): string => {
    if (!hidden.size || !text) return text
    if (text.startsWith(catalogPrefix) && text.endsWith('.')) {
      try {
        const names: unknown = JSON.parse(text.slice(catalogPrefix.length, -1))
        if (Array.isArray(names) && names.every(name => typeof name === 'string')) {
          const visible = names.filter(name => !hidden.has(name))
          if (visible.length === names.length) return text
          return visible.length ? catalogPrefix + JSON.stringify(visible) + '.' : ''
        }
      } catch {
        // Never include the catalog or parser error in diagnostics.
      }
    }
    if (!reported) {
      reported = true
      warn('Unrecognized DSH MCP resource catalog. Section hidden for this workspace Agent.')
    }
    return ''
  }
}

export function isolateServers(agent: Agent, names: ReadonlySet<string>, valid: () => boolean,
  restricted: () => void) {
  const ctx = agent.ctx
  if (scopeOf(ctx) !== agent || !names.size) throw new Error('Invalid MCP isolation scope')
  const replacements = new Map<string, McpConnectionStatusHandle>()
  const prefixes = [...names].map(name => ({ name, prefix: 'mcp__' + name + '__' }))
  const serverOf = (tool: string) => prefixes.find(item => tool.startsWith(item.prefix))?.name
  const connected = (name: string) => {
    const handle = replacements.get(name)
    return handle?.current().state === 'connected' ? handle : undefined
  }

  // A read-only child sees the Agent's own registrations as inherited. DSH
  // applies the Agent's restrictions to those lookups, including late changes.
  const inherited = {}
  bindScopeParent(inherited, agent)
  const admitted = (name: string) => ctx.tools.getRegistration(name, inherited) === ctx.tools.getRegistration(name, agent)
  const blocked = new Map<string, () => void>()
  let checking = false
  function clearRestrictions() {
    for (const release of blocked.values()) release()
    blocked.clear()
  }
  function refresh() {
    if (checking) return
    checking = true
    try {
      for (const { name } of ctx.tools.getAll(agent)) {
        const server = serverOf(name)
        if (!server && !resourceTools.has(name)) continue
        const global = ctx.tools.getRegistration(name)
        const local = ctx.tools.getRegistration(name, agent)
        if (local && local !== global) {
          // The local definition already shadows the global one. Lift only our
          // own deny while it does, so the inherited lookup measures Host policy.
          blocked.get(name)?.()
          blocked.delete(name)
          if (!admitted(name)) restricted()
        } else if (server && global && !blocked.has(name)) {
          blocked.set(name, ctx.tools.restrict({ deny: [name] }))
        }
      }
    } finally {
      checking = false
    }
  }

  // Keep the inherited block alive independently of the replacement client.
  const dispose = ctx.effect(function* () {
    // Shadow inherited instructions before DSH evaluates their providers. A later
    // scoped client takes precedence while mounted and reveals the empty section on disposal.
    for (const name of names) {
      yield ctx.systemPrompt.section({
        name: 'mcp:' + name, order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'), text: '',
      })
    }
    const filterCatalog = createCatalogFilter(message => ctx.logger.warn(message))
    yield ctx.tools.guard(call => {
      const name = serverOf(call.name)
      if (name && (!call.definition || !valid() || !admitted(call.name) || !connected(name)?.registers(call.definition))) {
        return 'Workspace MCP tool unavailable'
      }
      if (!resourceTools.has(call.name)) return
      if (!admitted(call.name)) return 'Workspace MCP resource unavailable'
      const args = call.arguments
      if (args && typeof args === 'object' && 'server' in args &&
          typeof args.server === 'string' && names.has(args.server) && (!valid() || !connected(args.server))) {
        return 'Workspace MCP resource unavailable'
      }
    })
    yield ctx.on('system-prompt/assemble', async (_, context, next) => {
      const result = await next()
      if (context.scope !== agent) return result
      const hidden = replacements.size && valid() ? new Set([...names].filter(name => !connected(name))) : names
      if (!hidden.size) return result
      for (const section of result.sections) {
        if (!section.text || section.retire) continue
        if (section.name === 'mcp-resource-servers') section.text = filterCatalog(section.text, hidden)
        // A client can disconnect before its scoped registrations finish disposing.
        if (section.name.startsWith('mcp:') && hidden.has(section.name.slice(4).replace(/:tools$/, ''))) {
          section.text = ''
        }
      }
      return result
    })
    yield clearRestrictions
    refresh()
    yield ctx.on('tools/change', refresh)
  })
  return {
    dispose,
    // Only inside idle maintenance after the clients have closed. Keep call guards
    // installed while checking the underlying Host policy in one synchronous turn.
    checkInherited(check: () => boolean) {
      checking = true
      try {
        clearRestrictions()
        return check()
      } finally {
        checking = false
        refresh()
      }
    },
    refresh,
    bind(name: string, status: McpConnectionStatusHandle) {
      if (!names.has(name)) throw new Error('Unexpected MCP replacement')
      replacements.set(name, status)
    },
    ready(name: string) { return !!connected(name) },
    toolNames() {
      const result = new Map<string, string[]>()
      // Only advertise definitions owned by this Agent's live replacement.
      for (const tool of ctx.tools.getAll(agent)) {
        const name = serverOf(tool.name)
        if (!name) continue
        const handle = replacements.get(name)
        if (handle?.current().state !== 'connected' || !handle.registers(tool) || !admitted(tool.name)) continue
        const local = tool.name.slice(('mcp__' + name + '__').length)
        if (!/^[\w.-]+$/.test(local)) continue
        const names = result.get(name) ?? []
        names.push(local)
        result.set(name, names)
      }
      return result
    },
  }
}
