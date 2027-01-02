import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, readdir, stat, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { approvalKey, fingerprint, TrustStore } from '../dist/trust.js'
import { resolveLaunch, unchanged } from '../dist/review.js'

async function harness() {
  await mkdir('.cache', { recursive: true })
  const base = await mkdtemp(join(process.cwd(), '.cache', 'trust-'))
  const root = join(base, 'workspace')
  const home = join(base, 'home')
  const profile = join(home, 'profiles/web')
  const directory = join(profile, 'workspace-config')
  await mkdir(root)
  await mkdir(profile, { recursive: true })
  const owner = { id: 'sample', root, environment: 'main' }
  const store = new TrustStore(profile, owner)
  return { root, home, profile, directory, store, owner }
}

test('a failed trust record replacement leaves no staged approval', async t => {
  const { directory, owner, store } = await harness()
  const name = fingerprint(owner.id) + '.trust'
  const read = store.read.bind(store)
  t.mock.method(store, 'read', () => {
    const value = read()
    // Simulate a destination that becomes unwritable after the preflight check.
    mkdirSync(join(directory, name))
    return value
  })
  assert.throws(() => store.write('revoked'), { code: 'EISDIR' })
  assert.deepEqual(await readdir(directory), [name])
})

test('inspection leaves no record, while explicit revocation survives Web restarts', async () => {
  const { profile, directory, owner, store } = await harness()
  assert.equal(store.read(), undefined)
  await assert.rejects(stat(directory), { code: 'ENOENT' })
  store.write('revoked')
  const [name] = await readdir(directory)
  assert.equal(name, fingerprint(owner.id) + '.trust')
  assert.equal((await stat(directory)).mode & 0o777, 0o700)
  assert.equal((await stat(join(directory, name))).mode & 0o777, 0o600)
  assert.equal(new TrustStore(profile, owner).read(), 'revoked')
  assert.equal(new TrustStore(profile, { ...owner, id: 'other' }).read(), undefined)
  store.write('enabled')
  assert.equal(new TrustStore(profile, owner).read(), 'enabled')
  await writeFile(join(directory, name), fingerprint({ legacy: true }))
  assert.notEqual(store.read(), 'revoked')
})

test('persistent approval binds effective launches and cannot reuse old trust records', async () => {
  const { owner, directory, store, profile } = await harness()
  const actions = new Map([['a', 'add'], ['b', 'replace'], ['other', 'inherit']])
  const a = { name: 'a', executable: '/example/a', args: ['arg'], env: { A: 'marker', B: 'local' }, identity: 'v1' }
  const b = { ...a, name: 'b' }
  const key = approvalKey(owner, 'web', actions, [a, b])
  assert.equal(key, approvalKey(owner, 'web', new Map([['b', 'replace'], ['a', 'add']]),
    [b, { ...a, env: { B: 'local', A: 'marker' } }]))
  for (const change of [{ identity: 'v2' }, { env: { A: 'other', B: 'local' } }, { args: ['new'] },
    { timeouts: { startupTimeoutMs: 2000 } }, { script: { path: '/example/main.js', identity: 'v1' } }]) {
    assert.notEqual(key, approvalKey(owner, 'web', actions, [{ ...a, ...change }, b]))
  }
  assert.notEqual(key, approvalKey(owner, 'desktop', actions, [a, b]))
  assert.notEqual(key, approvalKey({ ...owner, environment: 'other' }, 'web', actions, [a, b]))
  assert.notEqual(key, approvalKey(owner, 'web', actions, [a]))
  assert.notEqual(key, approvalKey(owner, 'web', new Map(actions).set('a', 'replace'), [a, b]))
  assert.notEqual(key, approvalKey(owner, 'web', new Map(actions).set('other', 'disable'), [a, b]))
  store.write('enabled')
  assert.notEqual(store.read(), key)
  const path = join(directory, (await readdir(directory))[0])
  await writeFile(path, key.slice(5))
  assert.notEqual(store.read(), key)
  store.write(key)
  assert.match(key, /^mcp1:[a-f0-9]{64}$/)
  assert.equal(new TrustStore(profile, owner).read(), key)
  assert.equal((await stat(path)).size, 69)
  assert.throws(() => store.write('mcp1:broken'))
  store.write('revoked')
  assert.equal(store.read(), 'revoked')
})

test('reject linked, shared or project-controlled trust records', async () => {
  const { directory, owner, root, store } = await harness()
  assert.throws(() => new TrustStore(root, owner).write('revoked'))
  await symlink(root, directory)
  assert.throws(() => store.read())
  assert.throws(() => store.write('revoked'))
  const other = await harness()
  other.store.write('revoked')
  const [name] = await readdir(other.directory)
  await chmod(join(other.directory, name), 0o644)
  assert.throws(() => other.store.read())
})

test('Web and Desktop store independent decisions for the same workspace', async () => {
  const { home, owner, store } = await harness()
  const profile = join(home, 'profiles/desktop')
  await mkdir(profile)
  const desktop = new TrustStore(profile, owner)
  store.write('revoked')
  assert.equal(desktop.read(), undefined)
  desktop.write('revoked')
  store.write('enabled')
  assert.equal(new TrustStore(profile, owner).read(), 'revoked')
  assert.equal(store.read(), 'enabled')
})

test('discover a fixed Host program without rules, keep explicit restrictions and detect replacement', async () => {
  const { root, home } = await harness()
  const profile = { name: 'web', home }
  const server = { name: 'example', command: 'fixture-mcp', enabled: true, args: [] }
  await mkdir(join(home, 'bin'))
  const executable = join(home, 'bin', server.command)
  await writeFile(executable, 'fixture', { mode: 0o700 })
  const launch = await resolveLaunch(root, server, undefined, profile)
  assert.equal(launch.executable, executable)
  assert.equal(unchanged(launch), true)
  await assert.rejects(resolveLaunch(root, server, [], profile))
  const env = { NPM_CONFIG_CACHE: '/example/cache' }
  const explicit = await resolveLaunch(root, { ...server, env }, undefined, profile)
  assert.deepEqual(explicit.env, env)
  await assert.rejects(resolveLaunch(root, { ...server, env }, [], profile))
  await writeFile(executable, 'changed fixture')
  assert.equal(unchanged(launch), false)
})
