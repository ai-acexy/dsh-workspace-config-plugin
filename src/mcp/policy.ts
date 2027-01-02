import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import type { ProjectServer } from '../config.js'
import { resourceTools } from './isolation.js'

type HostServers = ReturnType<Context['mcpManager']['list']>

export function ambiguousNamespace(name: string, host: HostServers) {
  return name.includes('__') || host.some(other => other.configured && other.name.startsWith(name + '__'))
}

// An unrelated server can reconnect without changing any project binding.
// Track namespace collisions and additions too, including an inactive disable.
export function hostSnapshot(host: HostServers, servers: readonly ProjectServer[]) {
  const requested = new Map(servers.map(server => [server.name, server.enabled]))
  const prefixes = servers.map(server => server.name + '__')
  function version(items: HostServers) {
    const relevant = items.filter(({ configured, name }) =>
      configured && (requested.has(name) || prefixes.some(prefix => name.startsWith(prefix))))
    relevant.sort((a, b) => a.name.localeCompare(b.name))
    return JSON.stringify(relevant.map(({ name, status }) => {
      if (!requested.get(name)) return [name]
      return status.state === 'connected'
        ? [name, status.state, status.connectedAt, status.toolCount] : [name, status.state]
    }))
  }
  const initial = version(host)
  return (current: HostServers) => version(current) === initial
}

export function eligible(ctx: Context, agent: Agent, names: string[], launching: ReadonlySet<string>) {
  if (!names.length) return true
  const host = ctx.mcpManager.list().filter(s => s.configured)
  const visible = ctx.tools.getAll(agent)
  if (visible.some(tool => tool.name === 'run_code')) return false
  // A scoped MCP client also registers the three shared resource tools.
  if (names.some(name => launching.has(name))) {
    for (const name of resourceTools) {
      if (ctx.tools.getRegistration(name) && !visible.some(tool => tool.name === name)) return false
    }
  }
  return names.every(name => {
    if (ambiguousNamespace(name, host)) return false
    const tools = visible.filter(tool => tool.name.startsWith('mcp__' + name + '__'))
    if (!tools.every(tool => ctx.tools.getRegistration(tool.name, agent) === ctx.tools.getRegistration(tool.name))) return false
    const global = host.find(item => item.name === name)
    if (!global) return !tools.length
    // A deny-only operation grants no tools and remains effective on reconnect.
    if (!launching.has(name)) return true
    return global.status.state === 'connected' && global.status.toolCount === tools.length
  })
}
