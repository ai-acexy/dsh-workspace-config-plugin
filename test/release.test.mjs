import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import test from 'node:test'
import { evaluatePluginCompatibility, readPluginMeta } from '@deepseek-ai/dsh-app-boot'
import { detailImage, languageChain, localFiles, readPackageDocument } from '@deepseek-ai/dsh-plugin-detail'
import { checkFiles, checkVersion, registryState } from '../.github/scripts/release.mjs'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const pkg = { version: '0.4.10', integrity: 'sha512-example' }

test('the installed DSH development versions match the manifest and lockfile', () => {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  for (const name of Object.keys(manifest.devDependencies).filter(name => name.startsWith('@deepseek-ai/dsh'))) {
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
    devDependencies: {
      ...Object.fromEntries(Object.entries(manifest.devDependencies).map(([pkg, pin]) =>
        [pkg, pkg.startsWith('@deepseek-ai/dsh') ? version : pin])),
      '@deepseek-ai/dsh-llm': llm,
    },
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

const detailFiles = ['en', 'zh'].flatMap(lang => [
  `locale/${lang}.json`, `assets/overview/overview-${lang}.md`,
  `assets/overview/workspace-mcp-${lang}.jpg`, `assets/overview/workspace-tools-${lang}.jpg`,
  `assets/overview/workspace-mention-${lang}.jpg`, `assets/overview/workspace-retry-${lang}.jpg`,
])

test('DSH resolves the plugin icon, localized overview and package-local screenshots', async () => {
  const meta = readPluginMeta(manifest.name, import.meta.url)
  assert.equal(meta.error, undefined)
  assert.match(meta.icon, /^data:image\/png;base64,/)
  const files = localFiles(process.cwd(), manifest.version)
  const signal = AbortSignal.timeout(5000)
  for (const [request, lang] of [['zh-CN', 'zh'], ['en-US', 'en'], ['fr', 'en']]) {
    const locale = JSON.parse(readFileSync(`locale/${lang}.json`, 'utf8')).meta
    assert.ok(locale.title && locale.description)
    assert.equal(meta.title[lang], locale.title)
    assert.equal(meta.description[lang], locale.description)
    const doc = await readPackageDocument(files, '', languageChain(request), 1048576, signal)
    assert.equal(doc.origin, 'locale')
    assert.equal(doc.path, `assets/overview/overview-${lang}.md`)
    const images = Array.from(doc.markdown.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g), match => {
      const image = detailImage(doc.path, match[1])
      assert.equal(image?.mediaType, 'image/jpeg', match[1])
      assert.equal(readFileSync(image.path).readUInt16BE(0), 0xffd8)
      return image.path
    })
    assert.deepEqual(images.sort(), detailFiles.filter(path => path.endsWith(`-${lang}.jpg`)).sort())
  }
})

test('require runtime and localized detail files and reject unintended archive files', () => {
  const files = ['package.json', 'cordis.patch.yml', 'README.md', 'README_zh.md', 'LICENSE', 'assets/logo.png',
    ...globSync('dist/**/*', { withFileTypes: true }).filter(file => file.isFile())
      .map(file => relative(process.cwd(), join(file.parentPath, file.name)).replaceAll('\\', '/')),
    ...detailFiles].map(path => 'package/' + path)
  checkFiles(files)
  for (const file of files) {
    assert.throws(() => checkFiles(files.filter(path => path !== file)), /Missing/)
  }
  for (const file of ['package/extra.js', 'package/test/web.mjs', 'package/dist/index.js.map',
    'package/dist/client.js', 'package/dist/stale.js', 'package/dist/them/index.js', 'package/dist/mcp/stale.d.ts',
    'package/assets/install/package-en.jpg', 'package/assets/overview/workspace-draft-en.jpg', 'package/locale/draft.json']) {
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
