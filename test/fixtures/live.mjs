import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readSnapshot, planServers } from '../../dist/config.js'
import { proofRoot } from './web.mjs'

const server = fileURLToPath(new URL('./server.mjs', import.meta.url))
const shared = 'mcp__shared__ping'
const hostOnly = 'mcp__shared__host_only'
const print = message => console.info('PROOF ' + message)
export const inject = ['agents', 'commands', 'mcpManager', 'workspaceRegistry', 'tools', 'systemPrompt']

export function apply(ctx) {
  const root = proofRoot(ctx)
  const registry = ctx.workspaceRegistry
  for (const name of ['shared', 'common']) ctx.mcpManager.register(name, {
    transport: 'stdio', command: process.execPath, args: [server, 'HOST', name], cwd: root,
    reconnect: { enabled: false }, startupTimeoutMs: 10000,
  })
  async function check(agent) {
    const workspace = registry.resolveBySession(agent.session.id)
    const path = workspace && registry.environments.mainDirectory(workspace.defaultEnvironmentId)
    const id = ['A', 'B', 'C', 'D', 'E', 'F'].find(value => join(root, value) === path)
    if (!id || agent.session.header.cwd !== path || agent.session.header.origin) throw new Error('Owner')
    const { servers: entries } = await readSnapshot(path)
    const inherited = ctx.mcpManager.list().filter(item => item.configured).map(item => item.name)
    const plan = planServers(entries, new Set(inherited))
    if (ctx.agents.get(agent.session.id) !== agent || registry.resolveBySession(agent.session.id)?.id !== workspace.id) {
      throw new Error('Stale')
    }
    const operation = plan.get('shared')
    const calls = [shared, hostOnly, 'mcp__extra__ping', 'read_mcp_resource', 'list_mcp_resources', 'list_mcp_resource_templates'].map((name, index) => ({
      type: 'tool-call', id: 'proof-' + index, name,
      arguments: index >= 3 ? JSON.stringify({ server: 'shared', uri: index === 3 ? 'proof://marker' : undefined }) : '{}',
    }))
    const results = await ctx.tools.execute({ agent, calls, signal: AbortSignal.timeout(5000) })
    const markers = results.results.map(({ result }) =>
      JSON.stringify(result).match(/(?:MARKER|RESOURCE)_(?:HOST|A|B)/)?.[0] ?? (result.isError ? 'blocked' : 'visible'))
    const { sections } = await ctx.systemPrompt.assemble({ scope: agent })
    const instructions = sections.filter(s => s.name === 'mcp:shared')
      .flatMap(s => s.text.match(/WORKSPACE_FIXTURE_(?:HOST|A|B)/g) ?? [])
    const discoverable = sections.some(s => s.name === 'mcp-resource-servers' && s.text.includes('"shared"'))
    const common = sections.some(s => s.name === 'mcp-resource-servers' && s.text.includes('"common"'))
    return [id, 'plan=' + operation, ...markers, ...instructions, 'listed=' + discoverable, 'common=' + common].join(' ')
  }
  ctx.commands.register({
    name: 'proof-mcp', description: 'Run controlled local MCP fixtures', recordInput: false,
    async handler({ agent }) {
      try {
        const text = await check(agent)
        print(text)
        return { kind: 'success', text }
      } catch (error) {
        const known = ['Owner', 'Stale', 'Host not ready', 'Unapproved fixture']
        const text = known.includes(error.message) ? error.message : 'Fixture failure ' + error.name
        print(text)
        return { kind: 'error', text }
      }
    },
  })
  print('live ready')
}
