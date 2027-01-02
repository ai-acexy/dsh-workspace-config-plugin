import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { apply } from '../dist/index.js'
import { registerWorkspaceRpc } from '../dist/rpc.js'

test('workspace RPC classifies phases independently of Host diagnostic text', async () => {
  let service, handle, result
  registerWorkspaceRpc({
    agents: { get: () => ({}) },
    provide(name, api) {
      assert.equal(name, 'workspaceConfig')
      service = api
    },
    inject(_, setup) {
      setup({ connection: { rpc: { handle(_, callback) { handle = callback } } } })
    },
  }, { operate: async () => result })
  const signal = new AbortController().signal
  for (const [method, phase, expected] of [
    ['disable', 'revoked', true], ['disable', 'ready', false], ['later', 'deferred', true],
    ['enable', 'pending', true], ['once', 'pending', false], ['always', 'ready', true],
    ['retry', 'degraded', true], ['enable', 'defaults', true], ['once', 'blocked', true],
    ['retry', 'error', false], ['retry', 'suspended', false], ['enable', 'revoked', false],
  ]) {
    const payload = { sessionId: 'one', workspaceId: 'A' }
    if (['later', 'once', 'always'].includes(method)) payload.reviewId = 'a'.repeat(36)
    result = { phase, summary: expected ? 'Diagnostic changed.' : 'ready connected=1' }
    const response = await handle(method, payload, signal, { principal: { kind: 'owner' } })
    assert.deepEqual(response, { ok: true, value: expected }, method + ' ' + phase)
    assert.equal(await service.operate({}, 'A', method, signal), result.summary)
  }
})

for (const profile of ['web', 'desktop']) {
  test(profile + ' catalog is owner-only and never opens missing sessions', () => checkCatalog(profile))
}

async function checkCatalog(profile) {
  let handler
  const requests = []
  apply({
    get: name => name === 'profileContext' ? { name: profile } : undefined,
    on() {}, effect() {}, provide() {},
    agents: { list: () => [], get: id => { requests.push(id) } },
    commands: { register() {} },
    inject(_, setup) {
      setup({ connection: { rpc: { handle(channel, callback) {
        assert.equal(channel, '/workspace-config')
        handler = callback
      } } } })
    },
  })
  const read = (kind, method = 'list', id = 'missing') =>
    handler(method, id, new AbortController().signal, { principal: { kind } })
  assert.equal((await read('viewer')).ok, false)
  assert.equal((await read('owner', 'reload')).ok, false)
  assert.equal((await read('owner', 'list', {})).ok, false)
  const payload = { sessionId: 'missing', workspaceId: 'A' }
  assert.equal((await read('viewer', 'panel')).ok, false)
  for (const action of ['later', 'once', 'always']) {
    assert.equal((await read('viewer', action, { ...payload, reviewId: 'a'.repeat(36) })).ok, false)
    assert.equal((await read('owner', action, payload)).ok, false)
    assert.equal((await read('owner', action, { ...payload, reviewId: 1 })).ok, false)
  }
  for (const action of ['retry', 'enable', 'disable']) {
    assert.equal((await read('viewer', action, payload)).ok, false)
    assert.equal((await read('owner', action, { ...payload, target: 'bad name' })).ok, false)
  }
  assert.equal((await read('owner', 'revoke', payload)).ok, false)
  assert.equal((await read('owner', 'enable', { ...payload, target: 'shared' })).ok, false)
  assert.deepEqual(requests, [])
  assert.deepEqual(await read('owner'), { ok: true, value: null })
  assert.deepEqual(requests, ['missing'])
}

test('other profiles do not expose workspace controls', () => {
  for (const name of ['sdk', 'headless', 'custom', 'desktop-preview']) {
    apply({
      get: service => service === 'profileContext' ? { name } : undefined,
      on() {}, effect() {}, provide: assert.fail, inject: assert.fail,
      agents: { list: () => [] }, commands: { register() {} },
    })
  }
})

async function harness(t, debug = false) {
  await mkdir('.cache', { recursive: true })
  const root = await mkdtemp(join(process.cwd(), '.cache', 'agent-'))
  await mkdir(join(root, '.dsh'))
  const file = join(root, '.dsh', 'cordis.patch.yml')
  await writeFile(file, `
mcp:
  shared: {command: synthetic-marker}
`)
  const events = new Map()
  const warnings = []
  const agents = new Map()
  const owners = new Map()
  const inherited = [{ name: 'shared', configured: true }]
  let cleanup
  let command
  const ctx = {
    on: (name, callback) => events.set(name, callback),
    effect: setup => { cleanup = setup() },
    get: () => undefined,
    agents: { get: id => agents.get(id), list: () => [...agents.values()] },
    commands: { register: definition => { command = definition } },
    logger: { warn: text => warnings.push(text) },
    workspaceRegistry: {
      resolveBySession: id => owners.get(id),
      environments: { mainDirectory: () => root },
    },
    mcpManager: { list: () => inherited },
  }
  function create(id, header = {}, host = 'local') {
    const agent = {
      session: { id, header: { cwd: root, ...header } },
      ctx: { get: () => ({ currentHost: () => ({ kind: host }) }), effect: () => {} },
    }
    agents.set(id, agent)
    return agent
  }
  const existing = create('existing')
  const trace = t.mock.method(console, 'info', () => {})
  apply(ctx, { debug })
  t.after(cleanup)
  return {
    root, file, existing, create, inherited, warnings, trace,
    emit: (event, payload, next) => events.get(event)(payload, next),
    attach: id => owners.set(id, { id: 'workspace', defaultEnvironmentId: 'environment' }),
    inspect: agent => command.handler({ agent }),
    unload: cleanup,
  }
}

test('creation finishes before attachment and does not hold up a step', async t => {
  const h = await harness(t, true)
  const agent = h.create('synthetic-session')
  assert.equal(h.emit('agent/created', { agent }), undefined)
  assert.match((await h.inspect(agent)).text, /pending-attachment/)
  h.attach(agent.session.id)
  h.emit('domain/changed', { domain: 'workspace' })
  assert.equal(await h.emit('agent/pre-step', { agent }, async () => 'continued'), 'continued')
  assert.match((await h.inspect(agent)).text, /replace=1/)
  h.inherited.length = 0
  h.emit('mcp-manager/status')
  assert.match((await h.inspect(agent)).text, /add=1/)
  const logs = JSON.stringify([h.warnings, h.trace.mock.calls.map(call => call.arguments)])
  assert.ok(!logs.includes(h.root))
  assert.doesNotMatch(logs, /synthetic-marker|synthetic-session|shared/)
})

test('reload deduplicates live agents and ignores replaced or disposed objects', async t => {
  const h = await harness(t, true)
  const agent = h.existing
  h.emit('agent/created', { agent })
  h.attach(agent.session.id)
  const pending = h.inspect(agent)
  const replacement = h.create(agent.session.id)
  h.emit('agent/created', { agent: replacement })
  assert.equal((await pending).kind, 'error')
  h.emit('agent/disposed', { agent })
  assert.match((await h.inspect(replacement)).text, /replace=1/)
  assert.equal(h.trace.mock.calls.filter(call => call.arguments[0].endsWith(' created')).length, 2)
  await h.unload()
  assert.equal((await h.inspect(replacement)).kind, 'error')
})

test('skip unrelated or ineligible sessions and keep diagnostics private', async t => {
  const h = await harness(t)
  for (const [reason, header, host] of [
    ['ineligible', { origin: 'subagent' }], ['ineligible', { origin: 'side' }],
    ['root-mismatch', { cwd: h.root + '-sibling' }], ['remote', {}, 'remote'],
  ]) {
    const agent = h.create(reason, header, host)
    h.attach(reason)
    h.emit('agent/created', { agent })
    assert.match((await h.inspect(agent)).text, new RegExp(reason))
  }
  h.attach('existing')
  await writeFile(h.file, '!!js synthetic-marker')
  assert.match((await h.inspect(h.existing)).text, /inspection-failed/)
  assert.doesNotMatch(h.warnings.join(' '), /synthetic-marker/)
  assert.equal(h.trace.mock.calls.length, 0)
})
