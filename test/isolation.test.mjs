import assert from 'node:assert/strict'
import test from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { createCatalogFilter } from '../dist/mcp/isolation.js'
import { clientCleanup } from '../dist/mcp/scoped-client.js'
import { ambiguousNamespace, hostSnapshot } from '../dist/mcp/policy.js'
import { formatServices } from '../dist/mcp/activation.js'

const hidden = new Set(['shared'])
const prefix = '## MCP resource servers\n\nUse list_mcp_resources, list_mcp_resource_templates, ' +
  'or read_mcp_resource with one of these names as the server argument: '

test('withdraw disabled providers without hiding peers or matching a prefix', () => {
  const filterCatalog = createCatalogFilter(assert.fail)
  assert.equal(filterCatalog(prefix + '["shared","shared2","common"].', hidden),
    prefix + '["shared2","common"].')
  assert.equal(filterCatalog(prefix + '["shared"].', hidden), '')
  assert.equal(filterCatalog(prefix + '["common"].', hidden), prefix + '["common"].')
  assert.equal(filterCatalog(prefix + '["shared","a[b]"].', hidden), prefix + '["a[b]"].')
  assert.equal(filterCatalog('', hidden), '')
})

test('withdraw changed catalogs and warn just once without logging their contents', () => {
  const warnings = []
  const filterCatalog = createCatalogFilter(message => warnings.push(message))
  for (const text of ['new format: shared', 'Available: shared ["common"].',
    prefix + '[shared].', prefix + '[null].', prefix + '["common"] shared.', prefix + '["shared"] ["common"].']) {
    assert.equal(filterCatalog(text, new Set()), text)
    assert.equal(filterCatalog(text, hidden), '')
  }
  assert.equal(warnings.length, 1)
  assert.doesNotMatch(warnings[0], /shared|common|JSON|Available/)
  assert.equal(filterCatalog(prefix + '["shared","common"].', hidden), prefix + '["common"].')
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

test('reject only ambiguous server namespaces and identify an unapplied disable', () => {
  const host = [{ name: 'shared__peer', configured: true }, { name: 'extra__peer', configured: false }]
  assert.ok(ambiguousNamespace('bad__name', []))
  assert.ok(ambiguousNamespace('shared', host))
  assert.ok(!ambiguousNamespace('share', host))
  assert.ok(!ambiguousNamespace('extra', host))
  const services = new Map([['shared', { state: 'fallback', disableFailed: true }]])
  assert.match(formatServices(services, ['shared']), /shared  fallback \(disable not applied, inherits Host settings\)/)
})

test('the report reflects current inheritance without overriding project rows', () => {
  const services = new Map([['shared', { state: 'disabled' }]])
  assert.match(formatServices(services, ['shared', 'new']), /shared  disabled\nnew  inherited$/)
  assert.doesNotMatch(formatServices(services, ['shared']), /inherited/)
})
