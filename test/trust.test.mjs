import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readFile, readdir, stat, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { fingerprint, TrustStore, WorkspaceTrust } from '../dist/trust.js'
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
  const controller = new AbortController()
  const key = fingerprint({ owner, revision: 'test' })
  const review = {
    key, store, signal: controller.signal, explicit: false, current: async () => true,
    confirm: async () => true,
  }
  return { root, home, profile, directory, store, owner, controller, review }
}

test('concurrent requests share one approval and a new Host reads only the matching decision', async () => {
  const { profile, directory, owner, review } = await harness()
  const trust = new WorkspaceTrust()
  let count = 0
  review.confirm = async () => { count++; return true }
  assert.deepEqual(await Promise.all([trust.authorize(review), trust.authorize(review)]), [true, true])
  assert.equal(count, 1)
  const [name] = await readdir(directory)
  assert.match(name, /^[0-9a-f]{64}\.trust$/)
  assert.equal((await stat(directory)).mode & 0o777, 0o700)
  assert.equal((await stat(join(directory, name))).mode & 0o777, 0o600)
  assert.equal(await readFile(join(directory, name), 'utf8'), review.key)
  const restarted = new WorkspaceTrust()
  const store = new TrustStore(profile, owner)
  assert.equal(await restarted.authorize({ ...review, store, confirm: async () => assert.fail() }), true)
  assert.equal(new TrustStore(profile, { ...owner, id: 'other' }).read(), undefined)
  for (const change of ['args', 'revision', 'policy', 'executable', 'environment']) {
    const key = fingerprint({ owner, revision: 'test', [change]: 'changed' })
    assert.equal(await restarted.authorize({ ...review, key, confirm: async () => false }), false)
  }
})

test('declining is quiet until explicit retry and revocation survives restart', async () => {
  const { review, store } = await harness()
  const trust = new WorkspaceTrust()
  assert.equal(await trust.authorize({ ...review, confirm: async () => false }), false)
  assert.equal(await trust.authorize(review), false)
  assert.equal(await trust.authorize({ ...review, explicit: true }), true)
  store.write('revoked')
  const restarted = new WorkspaceTrust()
  assert.equal(await restarted.authorize(review), false)
  assert.equal(await restarted.authorize({ ...review, explicit: true }), true)
})

test('never persist a stale, cancelled or superseded answer', async () => {
  for (const change of ['cancel', 'stale', 'revoke']) {
    const { controller, review, store } = await harness()
    let current = true
    assert.equal(await new WorkspaceTrust().authorize({
      ...review, current: async () => current,
      async confirm() {
        if (change === 'cancel') controller.abort()
        if (change === 'stale') current = false
        if (change === 'revoke') store.write('revoked')
        return true
      },
    }), false)
    assert.equal(store.read(), change === 'revoke' ? 'revoked' : undefined)
  }
})

test('reject linked, shared or project-controlled trust records', async () => {
  const { directory, owner, root, store, review } = await harness()
  assert.throws(() => new TrustStore(root, owner).write(review.key))
  await symlink(root, directory)
  assert.throws(() => store.read())
  assert.throws(() => store.write(review.key))
  const other = await harness()
  other.store.write(review.key)
  const [name] = await readdir(other.directory)
  await chmod(join(other.directory, name), 0o644)
  assert.throws(() => other.store.read())
})

test('discover a fixed Host program without rules, keep explicit restrictions and detect replacement', async () => {
  const { root, home } = await harness()
  const server = { name: 'example', command: 'fixture-mcp', enabled: true, args: [] }
  await mkdir(join(home, 'bin'))
  const executable = join(home, 'bin', server.command)
  await writeFile(executable, 'fixture', { mode: 0o700 })
  const launch = await resolveLaunch(root, server, undefined, home)
  assert.equal(launch.executable, executable)
  assert.equal(unchanged(launch), true)
  await assert.rejects(resolveLaunch(root, server, [], home))
  await assert.rejects(resolveLaunch(root, { ...server, command: 'node' }, undefined, home))
  await assert.rejects(resolveLaunch(root, { ...server, args: ['--api-key', 'synthetic'] }, undefined, home))
  await writeFile(executable, 'changed fixture')
  assert.equal(unchanged(launch), false)
})
