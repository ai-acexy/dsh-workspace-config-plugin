import assert from 'node:assert/strict'
import test from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { filterCatalog } from '../dist/isolation.js'
import { clientCleanup } from '../dist/scoped-client.js'
import { hostSnapshot } from '../dist/policy.js'
import { formatServices } from '../dist/activation.js'

const hidden = new Set(['shared'])

test('withdraw disabled providers without hiding peers or matching a prefix', () => {
  const prefix = '## MCP resource servers\n\nAvailable: '
  assert.equal(filterCatalog(prefix + '["shared","shared2","common"].', hidden),
    prefix + '["shared2","common"].')
  assert.equal(filterCatalog(prefix + '["shared"].', hidden), '')
  assert.equal(filterCatalog(prefix + '["common"]', hidden), prefix + '["common"]')
})

test('withdraw unexpected catalog shapes only when a server is hidden', () => {
  for (const text of ['new format: shared', 'not JSON [shared]', '[null]', '["common"] shared']) {
    assert.equal(filterCatalog(text, hidden), '')
    assert.equal(filterCatalog(text, new Set()), text)
  }
})

test('instance cleanup remains authoritative after Cordis disposes the fiber', async () => {
  for (const result of [undefined, { closeConfirmed: false }, { closeConfirmed: true, cleanupError: 'fixture' },
    { closeConfirmed: true }]) {
    let closes = 0
    const cleanup = clientCleanup(() => ({ async dispose() { closes++; return result } }))
    const fiber = new Context().plugin({
      name: 'cleanup-fixture',
      async apply(ctx) { ctx.effect(() => cleanup.close) },
    })
    await fiber.await()
    await fiber.dispose()
    if (result?.closeConfirmed && !result.cleanupError) await cleanup.dispose(fiber)
    else await assert.rejects(cleanup.dispose(fiber), /MCP cleanup unconfirmed/)
    assert.equal(closes, 1)
  }
})

test('track replacement identity, inactive names and ambiguous prefixes without coupling unrelated peers', () => {
  const server = (name, connectedAt = 1) => ({
    name, configured: true, status: { state: 'connected', toolCount: 2, connectedAt },
  })
  const shared = server('shared')
  const current = hostSnapshot([shared, server('common')], [
    { name: 'shared', enabled: true }, { name: 'absent', enabled: false },
  ])
  assert.ok(current([server('common', 2), shared, server('shared2')]))
  assert.ok(!current([server('shared', 2)]))
  assert.ok(!current([shared, server('absent')]))
  assert.ok(!current([shared, server('shared__conflict')]))
  assert.ok(!current([]))
})

test('the report reflects current inheritance without overriding project rows', () => {
  const services = new Map([['shared', { state: 'disabled' }]])
  assert.match(formatServices(services, ['shared', 'new']), /shared  disabled\nnew  inherited$/)
  assert.doesNotMatch(formatServices(services, ['shared']), /inherited/)
})
