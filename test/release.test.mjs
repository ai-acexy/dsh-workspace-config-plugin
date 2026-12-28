import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkVersion, registryState } from '../.github/scripts/release.mjs'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const pkg = { version: '0.4.10', integrity: 'sha512-example' }

function metadata(latest, integrity) {
  return {
    name: manifest.name,
    'dist-tags': { latest },
    versions: integrity ? { [pkg.version]: { dist: { integrity } } } : {},
  }
}

test('require stable matching tags, public access and the supported DSH series', () => {
  const tag = 'v' + manifest.version
  checkVersion(manifest, tag)
  assert.throws(() => checkVersion(manifest, 'v1.0.0-preview'))
  assert.throws(() => checkVersion({ ...manifest, private: true }, tag))
  assert.throws(() => checkVersion({ ...manifest, version: '99.0.0' }, 'v99.0.0'))
  assert.throws(() => checkVersion({ ...manifest, name: 'other' }, tag))
})

test('publish missing versions and skip identical releases only after verification', () => {
  assert.equal(registryState(pkg, metadata('0.4.9')), 'missing')
  assert.equal(registryState(pkg, metadata('0.4.9', pkg.integrity)), 'pending')
  assert.equal(registryState(pkg, metadata(pkg.version, pkg.integrity)), 'published')
})

test('reject mismatched archives, inconsistent metadata and downgrades', () => {
  assert.throws(() => registryState(pkg, metadata(pkg.version, 'different')), /integrity|archive/i)
  assert.throws(() => registryState(pkg, metadata(pkg.version)), /Inconsistent/)
  assert.throws(() => registryState(pkg, metadata('0.4.11')), /downgrade/)
  assert.throws(() => registryState(pkg, metadata('1.0.0')), /downgrade/)
})
