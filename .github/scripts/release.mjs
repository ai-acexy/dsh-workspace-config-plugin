import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const registry = 'https://registry.npmjs.org/'
const name = '@acexy/dsh-workspace-config-plugin'
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const dshVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const integrity = data => 'sha512-' + createHash('sha512').update(data).digest('base64')

function checkMetadata(manifest, tag) {
  assert.equal(manifest.name, name)
  assert.match(manifest.version, stable)
  assert.equal(tag, 'v' + manifest.version)
  const series = manifest.version.split('.').slice(0, 2).join('.') + '.'
  const range = manifest.engines.dsh
  const pin = manifest.devDependencies['@deepseek-ai/dsh']
  assert.ok(range.startsWith('^' + series) && pin.startsWith(series), 'Expected the same DSH series')
  assert.match(range.slice(1), dshVersion)
  assert.match(pin, dshVersion)
  for (const [pkg, version] of Object.entries(manifest.devDependencies)) {
    if (pkg.startsWith('@deepseek-ai/dsh-')) assert.equal(version, pin, pkg)
  }
  for (const [peer, requirement] of Object.entries(manifest.peerDependencies)) {
    if (peer.startsWith('@deepseek-ai/dsh-')) assert.equal(requirement, range, peer)
  }
  assert.equal(manifest.publishConfig.access, 'public')
  assert.equal(manifest.publishConfig.registry, registry)
  assert.equal(manifest.repository.url, 'git+https://github.com/ai-acexy/dsh-workspace-config-plugin.git')
  assert.equal(manifest.exports['./client'], './dist/client.js')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.dsh.bundle.patch, 'cordis.patch.yml')
  assert.ok(!manifest.private)
}

export function checkVersion(manifest, tag) {
  checkMetadata(manifest, tag)
  const { evaluatePluginCompatibility } = createRequire(import.meta.url)('@deepseek-ai/dsh-app-boot')
  const pin = manifest.devDependencies['@deepseek-ai/dsh']
  assert.equal(evaluatePluginCompatibility(manifest, {}, pin), undefined, 'Pinned DSH must satisfy engines.dsh')
}

export function checkFiles(list) {
  // Derive the expected Host files from this checkout, never from a possibly stale dist/.
  const modules = globSync('**/*.ts', { cwd: new URL('../../src/', import.meta.url), exclude: ['**/*.d.ts'] })
  const required = ['package.json', 'cordis.patch.yml', 'dist/client.js',
    ...modules.flatMap(file => {
      const base = 'dist/' + file.replaceAll('\\', '/').slice(0, -3)
      return [base + '.js', base + '.d.ts']
    }),
    'README.md', 'README_zh.md', 'LICENSE', 'assets/logo.png',
    ...['en', 'zh'].flatMap(language => [
      `locale/${language}.json`, `assets/overview/overview-${language}.md`,
      ...['mcp', 'tools', 'mention', 'retry'].map(view => `assets/overview/workspace-${view}-${language}.jpg`),
    ])]
  const expected = new Set(required.map(path => 'package/' + path))
  for (const entry of list) assert.ok(expected.delete(entry), 'Unexpected or duplicate ' + entry)
  assert.equal(expected.size, 0, 'Missing ' + [...expected].join(', '))
}

function readPackage(tag, validate) {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
  const { version } = manifest
  validate(manifest, tag ?? 'v' + version)
  if (tag) assert.ok(readFileSync('.github/releases/' + tag + '.md', 'utf8').trim())
  const file = './acexy-dsh-workspace-config-plugin-' + version + '.tgz'
  const list = execFileSync('tar', ['-tzf', file], { encoding: 'utf8' }).trim().split('\n')
  checkFiles(list)
  const packed = execFileSync('tar', ['-xOzf', file, 'package/package.json'], { encoding: 'utf8' })
  assert.deepEqual(JSON.parse(packed), manifest)
  return { version, file, integrity: integrity(readFileSync(file)) }
}

export function registryState(pkg, metadata) {
  assert.equal(metadata.name, name)
  const latest = metadata['dist-tags'].latest
  assert.match(latest, stable)
  const current = latest.split('.').map(Number)
  const target = pkg.version.split('.').map(Number)
  const index = current.findIndex((value, i) => value !== target[i])
  assert.ok(index === -1 || current[index] < target[index], 'Refusing to downgrade latest')
  const existing = metadata.versions[pkg.version]
  if (!existing) {
    assert.notEqual(latest, pkg.version, 'Inconsistent npm metadata')
    return 'missing'
  }
  assert.equal(existing.dist.integrity, pkg.integrity, 'Published archive differs from this build')
  return latest === pkg.version ? 'published' : 'pending'
}

async function request(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('npm registry HTTP ' + response.status)
  return response
}

async function inspect(pkg) {
  const metadata = await (await request(registry + name.replace('/', '%2f'))).json()
  const state = registryState(pkg, metadata)
  if (state === 'published') {
    const url = new URL(metadata.versions[pkg.version].dist.tarball)
    assert.equal(url.origin, new URL(registry).origin)
    const bytes = await (await request(url)).arrayBuffer()
    assert.equal(integrity(Buffer.from(bytes)), pkg.integrity, 'Downloaded archive differs from this build')
  }
  return state
}

async function main([mode, tag]) {
  assert.ok(['check', 'inspect', 'publish'].includes(mode))
  if (mode !== 'check') assert.ok(tag)
  // The publish job receives the checked archive and checkout without node_modules.
  const pkg = readPackage(tag, mode === 'publish' ? checkMetadata : checkVersion)
  if (mode === 'check') return console.log(pkg.file, pkg.integrity)
  const state = await inspect(pkg)
  if (mode === 'inspect') {
    assert.notEqual(state, 'pending', 'Version exists but latest does not point to it')
    return console.log(state)
  }
  if (state === 'published') return
  if (state === 'missing') {
    assert.equal(integrity(readFileSync(pkg.file)), pkg.integrity)
    execFileSync('npm', ['publish', pkg.file, '--access=public', '--provenance', '--tag=latest',
      '--ignore-scripts', '--registry=' + registry], { stdio: 'inherit', timeout: 180000 })
  }
  for (let i = 0; i < 36; i++) {
    await sleep(10000)
    if (await inspect(pkg) === 'published') return
  }
  throw new Error('Timed out waiting for npm to serve the verified archive')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv.slice(2))
}
