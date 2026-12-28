import type { Agent } from '@deepseek-ai/dsh-agent'
import type { McpConnectionStatusHandle } from '@deepseek-ai/dsh-mcp-client'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-tools'

const resourceTools = new Set(['list_mcp_resources', 'list_mcp_resource_templates', 'read_mcp_resource'])

export function isMcpTool(name: string): boolean {
  return name.startsWith('mcp__') || resourceTools.has(name)
}

// DSH 0.4.0-rc.1 ends this public prompt section with a JSON array.
// Withdraw an unrecognized catalog instead of disclosing a hidden provider.
export function filterCatalog(text: string, hidden: ReadonlySet<string>): string {
  if (!hidden.size || !text) return text
  const start = text.lastIndexOf('[')
  const end = text.lastIndexOf(']') + 1
  if (start < 0 || end <= start || !/^\.?\s*$/.test(text.slice(end))) return ''
  try {
    const names: unknown = JSON.parse(text.slice(start, end))
    if (!Array.isArray(names) || !names.every(name => typeof name === 'string')) return ''
    const visible = names.filter(name => !hidden.has(name))
    return visible.length ? text.slice(0, start) + JSON.stringify(visible) + text.slice(end) : ''
  } catch {
    return ''
  }
}

export function isolateServers(agent: Agent, names: ReadonlySet<string>, valid = () => true) {
  const ctx = agent.ctx
  if (scopeOf(ctx) !== agent || !names.size) throw new Error('Invalid MCP isolation scope')
  const replacements = new Map<string, McpConnectionStatusHandle>()
  const prefixes = [...names].map(name => ({ name, prefix: 'mcp__' + name + '__' }))
  const serverOf = (tool: string) => prefixes.find(item => tool.startsWith(item.prefix))?.name
  const connected = (name: string) => {
    const handle = replacements.get(name)
    return handle?.current().state === 'connected' && valid() ? handle : undefined
  }

  const blocked = new Set<string>()
  const releases: Array<() => void> = []
  let checking = false
  function clearRestrictions() {
    for (const release of releases.splice(0)) release()
    blocked.clear()
  }
  function refresh() {
    if (checking) return
    const deny = ctx.tools.getAll(agent).map(tool => tool.name)
      .filter(tool => serverOf(tool) && !blocked.has(tool) && ctx.tools.getRegistration(tool))
    if (!deny.length) return
    // restrict() emits tools/change synchronously.
    for (const tool of deny) blocked.add(tool)
    releases.push(ctx.tools.restrict({ deny }))
  }

  // Keep the inherited block alive independently of the replacement client.
  const dispose = ctx.effect(function* () {
    yield ctx.tools.guard(call => {
      const name = serverOf(call.name)
      if (name && (!call.definition || !connected(name)?.registers(call.definition))) {
        return 'Workspace MCP tool unavailable'
      }
      const args = call.arguments
      if (resourceTools.has(call.name) && args && typeof args === 'object' && 'server' in args &&
          typeof args.server === 'string' && names.has(args.server) && !connected(args.server)) {
        return 'Workspace MCP resource unavailable'
      }
    })
    yield ctx.on('system-prompt/assemble', async (_, context, next) => {
      const result = await next()
      if (context.scope !== agent) return result
      const hidden = new Set([...names].filter(name => !connected(name)))
      for (const section of result.sections) {
        if (section.name === 'mcp-resource-servers') section.text = filterCatalog(section.text, hidden)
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
  }
}
