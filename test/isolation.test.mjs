import assert from 'node:assert/strict'
import test from 'node:test'
import { filterCatalog } from '../dist/isolation.js'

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
