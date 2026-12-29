import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkFiles, checkVersion, registryState } from '../.github/scripts/release.mjs'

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
  assert.throws(() => checkVersion({ ...manifest, exports: {} }, tag))
  assert.throws(() => checkVersion({ ...manifest, repository: { url: 'other' } }, tag))
  assert.throws(() => checkVersion({ ...manifest, dsh: { ...manifest.dsh, client: {} } }, tag))
})

test('require the Web entry and model sync module and reject unintended archive files', () => {
  const files = ['package.json', 'cordis.patch.yml', 'client.js', 'dist/index.js', 'dist/index.d.ts',
    'dist/model-sync.js', 'dist/model-sync.d.ts', 'README.md', 'README_zh.md', 'LICENSE', 'assets/logo.png',
    'dist/config.js', 'dist/config.d.ts'].map(path => 'package/' + path)
  checkFiles(files)
  for (const file of ['package/client.js', 'package/dist/model-sync.js', 'package/dist/model-sync.d.ts']) {
    assert.throws(() => checkFiles(files.filter(path => path !== file)), /Missing/)
  }
  for (const file of ['package/extra.js', 'package/test/web.mjs', 'package/dist/index.js.map']) {
    assert.throws(() => checkFiles([...files, file]))
  }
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
