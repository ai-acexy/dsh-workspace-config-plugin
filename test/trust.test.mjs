import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readdir, stat, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { fingerprint, TrustStore } from '../dist/trust.js'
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

test('automatic use leaves no record, while explicit revocation survives Web restarts', async () => {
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
