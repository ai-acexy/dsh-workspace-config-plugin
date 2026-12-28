import assert from 'node:assert/strict'
import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { parsePatch, planServers, readPatch } from '../dist/config.js'

const patch = servers => JSON.stringify([{ id: 'mcp-manager', config: { servers } }])
const server = { transport: 'stdio', command: 'example-mcp' }

test('inherit, replace, add and disable by name without mutating the Host', () => {
  const inherited = new Set(['common', 'database', 'github'])
  const { servers: entries } = parsePatch(`
- id: mcp-manager
  config:
    servers:
      database: { transport: stdio, command: local-db }
      github: { transport: stdio, command: example-mcp, enabled: false }
      browser: { transport: stdio, command: browser-mcp, args: ["--read-only"] }
`)
  assert.deepEqual(Object.fromEntries(planServers(entries, inherited)), {
    common: 'inherit', database: 'replace', github: 'disable', browser: 'add',
  })
  assert.deepEqual(entries[0], {
    name: 'database', command: 'local-db', args: [], enabled: true,
    timeouts: { startupTimeoutMs: 10000, toolCallTimeoutMs: 60000, closeTimeoutMs: 5000 },
  })
  assert.deepEqual([...inherited], ['common', 'database', 'github'])
  assert.deepEqual([...planServers([], inherited).values()], ['inherit', 'inherit', 'inherit'])
})

test('disabled-only patch still requests local suppression', () => {
  const { servers: entries } = parsePatch(patch({ github: { ...server, enabled: false } }))
  assert.equal(planServers(entries, new Set(['github'])).get('github'), 'disable')
  assert.equal(planServers(entries, new Set()).get('github'), 'inactive')
})

test('accept explicit Host defaults and bounded per-server deadlines', () => {
  const timeouts = { startupTimeoutMs: 30000, toolCallTimeoutMs: 15000, closeTimeoutMs: 1000 }
  const { servers: [entry] } = parsePatch(patch({ sample: {
    ...server, ...timeouts, env: {}, headers: {}, url: '', cwd: '.', reconnect: { enabled: false }, toolLoading: 'eager',
  } }))
  assert.deepEqual(entry.timeouts, timeouts)
})

test('official model and MCP rows work alone or in either order', () => {
  const model = { provider: 'example', model: 'example/v1', reasoningEffort: 'high' }
  const row = { id: 'agent-default-model', config: model }
  const [mcp] = JSON.parse(patch({ search: server }))
  assert.deepEqual(parsePatch(JSON.stringify([row])), { model, servers: [] })
  for (const rows of [[row, mcp], [mcp, row]]) {
    const result = parsePatch(JSON.stringify(rows))
    assert.deepEqual(result.model, model)
    assert.equal(result.servers[0].name, 'search')
  }
  for (const rows of [[row, row], [mcp, mcp], [row, mcp, row]]) {
    assert.throws(() => parsePatch(JSON.stringify(rows)))
  }
  for (const config of [
    { provider: 'example' }, { model: 'v1' }, { ...model, model: '' }, { ...model, provider: '${value}' },
    { ...model, reasoningEffort: 1 }, { ...model, key: 'forbidden' }, { ...model, model: 'invalid\nname' },
  ]) assert.throws(() => parsePatch(JSON.stringify([mcp, { ...row, config }])))
})

test('reject the entire patch on unsupported data', () => {
  for (const bad of [
    { env: { PATH: '.' } }, { enabled: 'true' }, { args: ['${credential:X}'] }, { args: [3] },
    { toolLoading: 'on-demand' }, { cwd: '..' }, { headers: { a: 'b' } }, { url: 'x' },
    { startupTimeoutMs: 30001 }, { toolCallTimeoutMs: 60001 }, { closeTimeoutMs: 5001 },
    { startupTimeoutMs: 0 }, { closeTimeoutMs: 1.5 }, { toolCallTimeoutMs: '10' },
    { reconnect: { enabled: true } }, { reconnect: { enabled: false, extra: true } },
    { command: '../server' }, { command: 'run command' }, { transport: 'streamable-http' },
  ]) {
    assert.throws(() => parsePatch(patch({ valid: server, bad: { ...server, ...bad } })))
  }
  for (const source of [
    '[]\n---\n[]', '- insert: []', '- id: other\n  config: {}',
    '- id: mcp-manager\n  config: !!js "sensitive-marker"',
    '- id: mcp-manager\n  config: {servers: {}, servers: {}}',
    '- id: mcp-manager\n  config: &ref {servers: {}}',
    '- id: mcp-manager\n  config: {servers: {__proto__: {}}}',
    '- id: mcp-manager\n  config: {servers: {<<: {}}}',
    patch({ constructor: server }), patch({ 'bad name': server }),
    ' '.repeat(65537), '['.repeat(30) + ']'.repeat(30),
  ]) assert.throws(() => parsePatch(source))
  assert.deepEqual(parsePatch('[]'), { servers: [] })
  assert.deepEqual(parsePatch('- id: mcp-manager\n  config: {}'), { servers: [] })
})

test('read only the exact regular file and reject linked directories or files', async () => {
  await mkdir('.cache', { recursive: true })
  const root = await mkdtemp(join(process.cwd(), '.cache', 'patch-'))
  const folder = join(root, '.dsh')
  await mkdir(folder)
  await writeFile(join(folder, 'cordis.patch.yml'), patch({ example: server }))
  assert.equal((await readPatch(root))[0].name, 'example')
  const child = join(root, 'child')
  await mkdir(child)
  assert.deepEqual(await readPatch(child), [])
  await symlink(folder, join(child, '.dsh'))
  await assert.rejects(readPatch(child))
  const linked = join(root, 'linked')
  await mkdir(join(linked, '.dsh'), { recursive: true })
  await symlink(join(folder, 'cordis.patch.yml'), join(linked, '.dsh', 'cordis.patch.yml'))
  await assert.rejects(readPatch(linked))
})
