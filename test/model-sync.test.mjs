import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, stat, symlink, writeFile } from 'node:fs/promises'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { parsePatch, readSnapshot } from '../dist/config.js'
import { saveWorkspaceModel, updateModel } from '../dist/model-sync.js'

const choice = { provider: 'project', model: 'new-model', reasoningEffort: 'high' }
const defaultEffort = { provider: 'alternative', model: 'other' }
const server = `# Keep these settings
mcp:
  search:
    command: proof-mcp
    args: ["a", "b"] # unchanged
    env: { EXAMPLE: "synthetic" }
`

test('append without rewriting existing settings, comments, BOM, document end or line endings', () => {
  const before = '\uFEFF---\r\n' + server.replaceAll('\n', '\r\n')
  const after = updateModel(before + '...\r\n', choice)
  assert.ok(after.startsWith(before))
  assert.ok(after.endsWith('...\r\n'))
  assert.doesNotMatch(after, /(?<!\r)\n/)
  assert.deepEqual(parsePatch(after).model, choice)
  assert.equal(updateModel(after, choice), after)
  for (const source of ['', '# empty\n', '---\n', '{}', '{mcp: {search: false}}', server.trimEnd()]) {
    assert.deepEqual(parsePatch(updateModel(source, choice)).model, choice)
  }
})

test('edit only model scalars, add or drop effort and preserve original quotes and comments', () => {
  const before = `model:
  provider: "before" # preferred provider
  id: 'previous' # keep
` + server
  const after = updateModel(before, choice)
  assert.equal(after, before.replace('"before"', '"project"').replace("'previous'", "'new-model'")
    .replace('# keep\n', '# keep\n  reasoningEffort: high\n'))
  const reverted = updateModel(after.replace('high\n', 'high # remembered\n'), defaultEffort)
  assert.deepEqual(parsePatch(reverted).model, defaultEffort)
  assert.ok(reverted.includes('# remembered'))
  assert.ok(reverted.endsWith(server))
  assert.equal(updateModel(reverted, defaultEffort), reverted)
})

test('preserve flow mappings, YAML-like identifiers and JSON syntax', () => {
  const json = JSON.stringify({ model: { provider: 'alternative', id: 'other' }, mcp: { search: false } })
  const next = updateModel(json, choice)
  assert.deepEqual(JSON.parse(next), { model: { provider: 'project', id: 'new-model', reasoningEffort: 'high' }, mcp: { search: false } })
  assert.deepEqual(JSON.parse(updateModel(next, defaultEffort)), JSON.parse(json))
  for (const model of ['null', 'false', '123', 'vendor: model # one', "a'b"]) {
    const after = updateModel('model: {id: old, provider: fixture}\n', { ...choice, model })
    assert.deepEqual(parsePatch(after).model, { ...choice, model })
    assert.deepEqual(parsePatch(updateModel(after, defaultEffort)).model, defaultEffort)
  }
})

async function fixture() {
  await mkdir('.cache', { recursive: true })
  const root = await mkdtemp(join(process.cwd(), '.cache', 'sync-'))
  const dir = join(root, '.dsh')
  return { root, dir, path: join(dir, 'cordis.patch.yml') }
}

test('create privately, avoid duplicate writes and retain existing file mode', async () => {
  const { root, path } = await fixture()
  await saveWorkspaceModel(root, choice, () => true)
  const snapshot = await readSnapshot(root)
  assert.deepEqual(snapshot.model, choice)
  assert.equal((await stat(path)).mode & 0o777, 0o600)
  await saveWorkspaceModel(root, choice, () => true)
  assert.ok(snapshot.unchanged())
  await saveWorkspaceModel(root, defaultEffort, () => true)
  assert.equal((await stat(path)).mode & 0o777, 0o600)
  assert.deepEqual((await readSnapshot(root)).model, defaultEffort)
})

test('do not replace broken, duplicate, linked or concurrently edited documents', async () => {
  const { root, dir, path } = await fixture()
  await mkdir(dir)
  for (const source of ['- invalid: [', server + server, 'unexpected: mapping', 'invalid', 'model: {provider: x, id: y, unknown: true}',
    '- id: agent-default-model\n  config: {provider: x, model: y}', 'model: {provider: x}', '[]']) {
    await writeFile(path, source)
    await assert.rejects(saveWorkspaceModel(root, choice, () => true))
    assert.equal(await readFile(path, 'utf8'), source)
  }
  await writeFile(path, server)
  const linked = await fixture()
  await mkdir(linked.dir)
  await symlink(path, linked.path)
  await assert.rejects(saveWorkspaceModel(linked.root, choice, () => true))
  const change = server + '# concurrent edit\n'
  let checks = 0
  await assert.rejects(saveWorkspaceModel(root, choice, () => {
    if (++checks === 2) writeFileSync(path, change)
    return true
  }))
  assert.equal(await readFile(path, 'utf8'), change)
  const fresh = await fixture()
  await assert.rejects(saveWorkspaceModel(fresh.root, choice, () => false))
  await assert.rejects(stat(fresh.dir), { code: 'ENOENT' })
})
