import test from 'node:test'
import assert from 'node:assert/strict'
import { applyDefaultModel } from '../dist/model.js'

const desired = { provider: 'local', model: 'sample', reasoningEffort: 'high' }
const choice = { provider: 'other', model: 'manual' }

function fixture() {
  const state = { next: null, lastUsed: null }
  const selected = []
  const ctx = {
    sessionProjections: {
      getProjections: () => ({ meta: { modelSelection: { error: false } }, values: { modelSelection: state } }),
    },
    llm: { isModelInCatalog: async () => true, resolveCallConfig: async () => desired },
  }
  const agent = { ctx, model: { select: model => selected.push(model) } }
  const controller = new AbortController()
  return {
    state, selected, ctx, controller,
    run: (valid = () => true) => applyDefaultModel(agent, desired, controller.signal, valid),
  }
}

test('only an empty session may receive a workspace default', async () => {
  const empty = fixture()
  assert.equal(await empty.run(), 'workspace')
  assert.deepEqual(empty.selected, [desired])
  for (const key of ['next', 'lastUsed']) {
    const f = fixture()
    f.state[key] = choice
    f.ctx.llm.isModelInCatalog = () => assert.fail('Already selected')
    assert.equal(await f.run(), 'session')
    assert.deepEqual(f.selected, [])
  }
})

test('do not overwrite an explicit choice made during catalog resolution', async () => {
  const f = fixture()
  f.ctx.llm.resolveCallConfig = async () => { f.state.next = choice }
  assert.equal(await f.run(), 'session')
  assert.deepEqual(f.selected, [])
})

test('reject unknown models, invalid efforts and missing session projections without selecting a model', async () => {
  const unknown = fixture()
  unknown.ctx.llm.isModelInCatalog = async () => false
  assert.equal(await unknown.run(), 'unavailable')
  const invalid = fixture()
  invalid.ctx.llm.resolveCallConfig = async () => { throw new Error('Invalid effort') }
  assert.equal(await invalid.run(), 'unavailable')
  const missing = fixture()
  missing.ctx.sessionProjections.getProjections = () => ({ values: {}, meta: {} })
  await assert.rejects(missing.run(), /state unavailable/)
  for (const f of [unknown, invalid, missing]) assert.deepEqual(f.selected, [])
})

test('stale approval and late catalog answers cannot change a session', async () => {
  const f = fixture()
  await assert.rejects(f.run(() => false), /Stale/)
  const catalog = Promise.withResolvers()
  f.ctx.llm.isModelInCatalog = () => catalog.promise
  const pending = f.run()
  f.controller.abort()
  await assert.rejects(pending, /Stale/)
  catalog.resolve(true)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(f.selected, [])
})
