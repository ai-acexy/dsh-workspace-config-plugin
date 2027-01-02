import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { scopeOf } from '@deepseek-ai/dsh-scope'

export function proofRoot(ctx) {
  const cache = fileURLToPath(new URL('../../.cache/', import.meta.url))
  const root = process.cwd()
  if (!root.startsWith(cache) || !/^workspace-proof-[a-zA-Z0-9]+$/.test(root.slice(cache.length)) ||
      ctx.get('profileContext')?.home !== join(root, 'home/.dsh')) {
    throw new Error('Expected isolated proof profile')
  }
  return root
}
export const inject = ['workspaceRegistry', 'agents', 'llm', 'tools', 'commands']
const print = message => console.info('PROOF ' + message)
export const modelCalls = []
export const routes = []

class LocalModel extends LlmAdapter {
  async listModels(provider) {
    if (provider === 'project-proof') return ['model-A', 'model-D'].map(id => ({ provider, id, name: id }))
    return [{ provider, id: 'workspace-proof', name: 'Workspace Proof' }]
  }
  async resolveModel(provider, model) {
    const info = await super.resolveModel(provider, model)
    info.context = { contextWindow: 262144 }
    if (provider === 'project-proof') info.reasoning = { efforts: [{ id: 'high', name: 'High' }] }
    return info
  }
  async *stream(request) {
    const names = request.tools?.map(tool => tool.name).filter(name => name.startsWith('mcp__')) ?? []
    const system = [request.system, ...request.messages.filter(m => m.role === 'system').map(m => m.content)]
    const textOf = part => typeof part === 'string' ? part : part?.text
    const prompt = system.flat().map(textOf).join('\n')
    const markers = ['HOST', 'A', 'B'].filter(id => prompt.includes('WORKSPACE_FIXTURE_' + id))
    // Inspect the actual model input. Keep only synthetic facts, never the prompt.
    const servers = ['common', 'extra', 'shared']
    const catalog = prompt.split('\n').filter(line => line.includes('list_mcp_resources') &&
      line.includes('server argument:'))
    modelCalls.push({
      names,
      instructions: servers.filter(name => prompt.includes('WORKSPACE_FIXTURE_HOST_' + name)),
      resources: servers.filter(name => catalog.some(line => line.includes(JSON.stringify(name)))),
      hasCatalog: prompt.includes('## MCP resource servers'),
    })
    routes.push([request.provider, request.model, request.reasoningEffort])
    const route = [request.provider, request.model, request.reasoningEffort].filter(Boolean).join('/')
    const text = names.length ? 'Local proof. Route: ' + route + '. Tools: ' + names.join(', ') +
      '. System markers including history: ' + markers.join(', ') : 'Workspace Proof'
    print(text)
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

export async function apply(ctx) {
  const root = proofRoot(ctx)
  ctx.llm.registerAdapter(['workspace-proof', 'project-proof'], new LocalModel())
  const registry = ctx.workspaceRegistry
  for (const id of ['A', 'B', 'C', 'D', 'E', 'F']) {
    const path = join(root, id)
    if (!(await registry.findByMainDirectory(path)).length) await registry.create(path, 'Proof ' + id)
  }
  const tool = description => ({
    name: 'proof_visibility', description, parameters: { type: 'object', properties: {} },
    output: { schema: { type: 'string' }, render: (_, text) => [{ type: 'text', text }] },
    async execute() { return description },
  })
  ctx.tools.register(tool('HOST'))
  ctx.commands.register({
    name: 'proof-scope', description: 'Check synthetic tool visibility',
    async handler({ agent }) {
      const owner = registry.resolveBySession(agent.session.id)
      const path = owner && registry.environments.mainDirectory(owner.defaultEnvironmentId)
      const id = ['A', 'B', 'C'].find(value => join(root, value) === path)
      if (!id || scopeOf(agent.ctx) !== agent) return { kind: 'error', text: 'Scope unavailable' }
      const dispose = agent.ctx.tools.restrict({ deny: ['proof_visibility'] })
      try {
        const hidden = !ctx.tools.getRegistration('proof_visibility', agent)
        const remove = agent.ctx.tools.register(tool(id))
        try {
          const scoped = ctx.tools.getRegistration('proof_visibility', agent)?.description === id
          const global = ctx.tools.getRegistration('proof_visibility')?.description === 'HOST'
          const text = 'workspace=' + id + ' hidden=' + hidden + ' scoped=' + scoped + ' global=' + global
          print(text)
          return { kind: 'success', text }
        } finally { remove() }
      } finally { dispose() }
    },
  })
  print('ready')
}
