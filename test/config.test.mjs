import assert from 'node:assert/strict'
import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { parsePatch, planServers, readSnapshot } from '../dist/config.js'

const patch = servers => JSON.stringify({ mcp: servers })
const server = { command: 'example-mcp' }

test('inherit, replace, add and disable by name without mutating the Host', () => {
  const inherited = new Set(['common', 'database', 'github'])
  const { servers: entries } = parsePatch(`
mcp:
  database: { command: local-db }
  github: false
  browser: { command: browser-mcp, args: ["--read-only"] }
`)
  assert.deepEqual(Object.fromEntries(planServers(entries, inherited)), {
    common: 'inherit', database: 'replace', github: 'disable', browser: 'add',
  })
  assert.deepEqual(entries[0], {
    name: 'database', command: 'local-db', args: [], enabled: true,
    timeouts: { startupTimeoutMs: 60000, toolCallTimeoutMs: 60000, closeTimeoutMs: 5000 },
  })
  assert.deepEqual([...inherited], ['common', 'database', 'github'])
  assert.deepEqual([...planServers([], inherited).values()], ['inherit', 'inherit', 'inherit'])
})

test('disabled-only patch still requests local suppression', () => {
  const { servers: entries } = parsePatch(patch({ github: false }))
  assert.equal(planServers(entries, new Set(['github'])).get('github'), 'disable')
  assert.equal(planServers(entries, new Set()).get('github'), 'inactive')
})

test('accept stdio paths, literal arguments, environment and DSH timer range', () => {
  const timeouts = { startupTimeoutMs: 600000, toolCallTimeoutMs: 120000, closeTimeoutMs: 10000 }
  const env = { NPM_CONFIG_CACHE: '/example/cache', 'my-var': '${value}', MULTI: 'one\ntwo', EMPTY: '' }
  const args = ['-c', 'first\nsecond', '${credential:X}', '{{literal}}', 'a b', '']
  for (const command of ['npx', '../server', './bin/my server', '/opt/example/server']) {
    const { servers: [entry] } = parsePatch(patch({ sample: {
      transport: 'stdio', command, args, ...timeouts, env,
    } }))
    assert.deepEqual(entry, { name: 'sample', enabled: true, command, args, env, timeouts })
  }
})

test('model and mcp work alone or in either order', () => {
  const model = { provider: 'example', id: 'example/v1', reasoningEffort: 'high' }
  const selection = { provider: 'example', model: 'example/v1', reasoningEffort: 'high' }
  const mcp = { search: server }
  assert.deepEqual(parsePatch(JSON.stringify({ model })), { model: selection, servers: [] })
  for (const config of [{ model, mcp }, { mcp, model }]) {
    const result = parsePatch(JSON.stringify(config))
    assert.deepEqual(result.model, selection)
    assert.equal(result.servers[0].name, 'search')
  }
  for (const bad of [
    { provider: 'example' }, { id: 'v1' }, { ...model, id: '' }, { ...model, provider: '${value}' },
    { ...model, reasoningEffort: 1 }, { ...model, key: 'forbidden' }, { ...model, id: 'invalid\nname' },
    { provider: 'example', model: 'example/v1' },
  ]) assert.throws(() => parsePatch(JSON.stringify({ mcp, model: bad })))
})

test('reject Cordis lists without a legacy fallback', () => {
  for (const source of [
    '[]', '- id: agent-default-model\n  config: { provider: example, model: v1 }',
    '- id: mcp-manager\n  config: { servers: {} }',
    '- insert: [{name: "@deepseek-ai/dsh-mcp-client", config: {serverName: demo, command: demo}}]',
  ]) assert.throws(() => parsePatch(source), /Cordis patch lists are unsupported/)
})

test('report unsupported HTTP by name without disclosing values', () => {
  const remote = { url: 'https://example.invalid/private-marker' }
  const partial = parsePatch(patch({ valid: server, other: remote }))
  assert.deepEqual(partial.servers.map(item => item.name), ['valid'])
  assert.deepEqual(partial.issues, ['mcp.other: HTTP is unsupported. Use a stdio command'])
  assert.throws(() => parsePatch(patch({ other: remote })), /mcp.other: HTTP is unsupported/)
})

test('reject the entire patch on malformed or unsafe data', () => {
  for (const bad of [
    { env: { 'bad=name': '.' } }, { env: { TEST: 1 } }, { env: { TEST: 'bad\0value' } },
    { env: { '': 'empty' } }, { env: { 'bad\0name': 'x' } },
    { enabled: 'true' }, { args: ['bad\0arg'] }, { args: [3] },
    { toolLoading: 'on-demand' }, { cwd: '..' }, { headers: { a: 'b' } }, { enabled: false },
    { startupTimeoutMs: 2147483648 }, { toolCallTimeoutMs: 2147483648 }, { closeTimeoutMs: 2147483648 },
    { startupTimeoutMs: 0 }, { closeTimeoutMs: 1.5 }, { toolCallTimeoutMs: '10' },
    { reconnect: { enabled: true } }, { reconnect: { enabled: false, extra: true } },
    { command: '' }, { command: '  ' }, { command: 'bad\0path' }, { transport: 'invalid' },
  ]) {
    assert.throws(() => parsePatch(patch({ valid: server, bad: { ...server, ...bad } })))
  }
  for (const source of [
    '{}\n---\n{}', 'insert: []', 'syncModel: false', 'mcp: []', 'mcp: {a: true}', 'mcp: {a: null}',
    'mcp: !!js "sensitive-marker"', 'mcp: {}\nmcp: {}', 'mcp: {a: false, a: false}',
    'model: {provider: p, id: m}\nmodel: {provider: p, id: m}',
    'mcp: &ref {}', 'mcp: {__proto__: {}}', 'mcp: {<<: {}}',
    patch(Object.fromEntries(Array.from({ length: 65 }, (_, i) => ['server' + i, false]))),
    patch({ constructor: server }), patch({ 'bad name': server }),
    ' '.repeat(65537), '['.repeat(30) + ']'.repeat(30),
  ]) assert.throws(() => parsePatch(source))
})

test('empty workspaces keep Host defaults', () => {
  for (const source of ['', '# no overrides', '{}', 'mcp: {}']) {
    assert.deepEqual(parsePatch(source), { servers: [] })
  }
})

test('read only the exact regular file and reject linked directories or files', async () => {
  await mkdir('.cache', { recursive: true })
  const root = await mkdtemp(join(process.cwd(), '.cache', 'patch-'))
  const folder = join(root, '.dsh')
  await mkdir(folder)
  await writeFile(join(folder, 'cordis.patch.yml'), patch({ example: server }))
  assert.equal((await readSnapshot(root)).servers[0].name, 'example')
  const child = join(root, 'child')
  await mkdir(child)
  assert.deepEqual((await readSnapshot(child)).servers, [])
  await symlink(folder, join(child, '.dsh'))
  await assert.rejects(readSnapshot(child))
  const linked = join(root, 'linked')
  await mkdir(join(linked, '.dsh'), { recursive: true })
  await symlink(join(folder, 'cordis.patch.yml'), join(linked, '.dsh', 'cordis.patch.yml'))
  await assert.rejects(readSnapshot(linked))
})

test('snapshot reads accept empty and exactly 64 KiB files but reject one extra byte', async () => {
  await mkdir('.cache', { recursive: true })
  const root = await mkdtemp(join(process.cwd(), '.cache', 'patch-size-'))
  await mkdir(join(root, '.dsh'))
  const path = join(root, '.dsh', 'cordis.patch.yml')
  for (const size of [0, 1, 65536]) {
    await writeFile(path, '#'.repeat(size))
    const snapshot = await readSnapshot(root)
    assert.deepEqual(snapshot.servers, [])
    assert.ok(snapshot.unchanged())
  }
  await writeFile(path, '#'.repeat(65537))
  await assert.rejects(readSnapshot(root), /Invalid workspace configuration/)
})
