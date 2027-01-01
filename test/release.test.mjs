import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { evaluatePluginCompatibility } from '@deepseek-ai/dsh-app-boot'
import { checkFiles, checkVersion, registryState } from '../.github/scripts/release.mjs'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const pkg = { version: '0.4.10', integrity: 'sha512-example' }

test('the installed DSH development versions match the manifest and lockfile', () => {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  for (const name of ['@deepseek-ai/dsh', '@deepseek-ai/dsh-llm']) {
    const path = 'node_modules/' + name
    const version = manifest.devDependencies[name]
    assert.equal(lock.packages[path].version, version, name + ' lockfile mismatch')
    assert.equal(JSON.parse(readFileSync(path + '/package.json', 'utf8')).version, version,
      name + ' installation differs from the lockfile. Run npm ci.')
  }
})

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

test('DSH accepts the supported RC and patch versions but rejects other series and earlier previews', () => {
  assert.equal(manifest.engines.dsh, '^0.4.0-rc.1')
  for (const version of ['0.4.0-rc.1', '0.4.0-rc.2', '0.4.0-rc.3', '0.4.0', '0.4.1-rc.1', '0.4.1', '0.4.99']) {
    assert.equal(evaluatePluginCompatibility(manifest, {}, version), undefined, version)
  }
  for (const version of ['0.3.99', '0.4.0-beta.1', '0.4.0-rc.0', '0.5.0-rc.1', '0.5.0', '1.0.0']) {
    const issue = evaluatePluginCompatibility(manifest, {}, version)
    assert.deepEqual(issue?.requirements, { 'engines.dsh': manifest.engines.dsh }, version)
  }
})

test('release checks keep the exact development pin inside the advertised DSH range', () => {
  const tag = 'v' + manifest.version
  const pinned = (version, llm = version) => ({
    ...manifest,
    devDependencies: { ...manifest.devDependencies, '@deepseek-ai/dsh': version, '@deepseek-ai/dsh-llm': llm },
  })
  for (const version of ['0.4.0-rc.1', '0.4.0-rc.10', '0.4.1']) checkVersion(pinned(version), tag)
  for (const version of ['0.4.0-beta.1', '0.4.0-rc.0', '^0.4.0-rc.2', '0.5.0']) {
    assert.throws(() => checkVersion(pinned(version), tag))
  }
  assert.throws(() => checkVersion(pinned('0.4.0-rc.2', '0.4.0-rc.1'), tag))
  const peerDependencies = { ...manifest.peerDependencies, '@deepseek-ai/dsh-agent': '0.4.0-rc.2' }
  assert.throws(() => checkVersion({ ...manifest, peerDependencies }, tag))
  for (const dsh of ['0.4.0-rc.2', '^0.4.0-rc.1 || ^0.5.0']) {
    assert.throws(() => checkVersion({ ...manifest, engines: { ...manifest.engines, dsh } }, tag))
  }
})

test('require the Web entry and model sync module and reject unintended archive files', () => {
  const files = ['package.json', 'cordis.patch.yml', 'dist/client.js', 'dist/index.js', 'dist/index.d.ts',
    'dist/them/index.js', 'dist/them/index.d.ts',
    'dist/model-sync.js', 'dist/model-sync.d.ts', 'README.md', 'README_zh.md', 'LICENSE', 'assets/logo.png',
    'dist/config.js', 'dist/config.d.ts'].map(path => 'package/' + path)
  checkFiles(files)
  for (const file of ['package/dist/client.js', 'package/dist/them/index.js', 'package/dist/them/index.d.ts',
    'package/dist/model-sync.js', 'package/dist/model-sync.d.ts']) {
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
