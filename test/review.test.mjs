import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { resolveLaunch, unchanged } from '../dist/review.js'

test('require one exact Host rule and explicit permission for Agent tools', async () => {
  await mkdir('.cache', { recursive: true })
  const base = await mkdtemp(join(process.cwd(), '.cache', 'rule-'))
  const root = join(base, 'workspace')
  await mkdir(root)
  const server = { name: 'shared', enabled: true, command: 'example-mcp', args: ['--read-only'] }
  const executable = join(base, server.command)
  await writeFile(executable, 'inert fixture', { mode: 0o700 })
  const rule = { root, executable, server: server.name, args: server.args, preset: 'standard', allowAgentTools: true }
  const resolve = rules => resolveLaunch(root, server, rules)
  const first = await resolve([rule])
  assert.equal(first.executable, executable)
  const shared = [first, { ...first, name: 'other' }]
  assert.ok(unchanged(shared))
  assert.ok(!unchanged([first, { ...first, identity: 'different' }]))
  await writeFile(executable, 'changed inert fixture')
  assert.ok(!unchanged(shared))
  assert.notEqual((await resolve([rule])).identity, first.identity)
  for (const mismatch of [
    { root: base }, { preset: 'chat' }, { server: 'other' }, { allowAgentTools: false }, { args: [] },
  ]) await assert.rejects(resolve([{ ...rule, ...mismatch }]))
  await assert.rejects(resolve([rule, rule]))
  await assert.rejects(resolveLaunch(root, { ...server, enabled: false }, [rule]))
  const local = join(root, server.command)
  await writeFile(local, 'project fixture', { mode: 0o700 })
  await assert.rejects(resolve([{ ...rule, executable: local }]))
  await mkdir(join(base, 'links'))
  const link = join(base, 'links', server.command)
  await symlink(executable, link)
  await assert.rejects(resolve([{ ...rule, executable: link }]))
  assert.equal((await resolveLaunch(root, { ...server, command: executable }, [rule])).executable, executable)
  await assert.rejects(resolveLaunch(root, { ...server, command: local }, [rule]), /No trusted Host rule/)
  await assert.rejects(resolveLaunch(root, { ...server, env: { PATH: base } }, [rule]), /No trusted Host rule/)
})

test('pass through launcher options and track direct entry files without executing them', async () => {
  await mkdir('.cache', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.cache', 'launch-'))
  const root = join(home, 'project')
  await mkdir(root)
  await mkdir(join(home, 'bin'))
  for (const command of ['node', 'python3', 'uvx', 'sh', 'npm', 'pnpm', 'yarn', 'bun', 'uv']) {
    await writeFile(join(home, 'bin', command), 'inert runtime', { mode: 0o700 })
    const resolve = args => resolveLaunch(root, { enabled: true, name: 'demo', command, args },
      undefined, { name: 'web', home })
    for (const args of [[], ['-c', 'demo'], ['-m', 'example'], ['--from', '../package', 'demo']]) {
      assert.deepEqual((await resolve(args)).args, args)
    }
    if (!['node', 'python3'].includes(command)) continue
    const arg = command + '-entry'
    await writeFile(join(root, arg), 'inert script', { mode: 0o600 })
    const plan = await resolve([arg, 'option'])
    assert.deepEqual(plan.args, [arg, 'option'])
    assert.ok(unchanged(plan))
    await writeFile(join(root, arg), 'modified script')
    assert.ok(!unchanged(plan))
  }
})

test('resolve commands from explicit paths and PATH and recheck symlink targets', async () => {
  const base = await mkdtemp(join(process.cwd(), '.cache', 'paths-'))
  const root = join(base, 'project')
  await mkdir(join(root, 'tools'), { recursive: true })
  const target = join(root, 'tools', 'my launcher')
  await writeFile(target, 'inert fixture', { mode: 0o700 })
  const link = join(root, 'link')
  await symlink(target, link)
  const server = { name: 'demo', enabled: true, args: ['--api-key', 'synthetic', 'two words'] }
  const resolve = (command, env) => resolveLaunch(root, { ...server, command, env }, undefined, { name: 'web', home: base })
  for (const command of [target, './tools/my launcher', 'my launcher']) {
    const plan = await resolve(command, { PATH: './missing:tools' })
    assert.equal(plan.executable, target)
    assert.deepEqual(plan.args, server.args)
    assert.ok(unchanged(plan))
  }
  await assert.rejects(resolve('my launcher', { PATH: './missing' }))
  await assert.rejects(resolve('tools'))
  const plan = await resolve('./link')
  assert.equal(plan.executable, link)
  assert.ok(unchanged(plan))
  await writeFile(target, 'changed fixture')
  assert.ok(!unchanged(plan))
})

test('forward npx options and env without running packages', async t => {
  await mkdir('.cache', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.cache', 'npx-'))
  const root = join(home, 'workspace')
  await mkdir(root)
  await mkdir(join(home, 'bin'))
  const executable = join(home, 'bin/npx')
  const cli = join(home, 'node_modules/npm/bin/npx-cli.js')
  await mkdir(join(home, 'node_modules/npm/bin'), { recursive: true })
  await writeFile(cli, 'inert fixture', { mode: 0o700 })
  await symlink(cli, executable)
  // Control both files checked by the npx launcher, independent of the runner's Node installation.
  const runtime = join(home, 'bin/node')
  await writeFile(runtime, 'inert runtime fixture', { mode: 0o700 })
  const original = process.execPath
  t.after(() => { process.execPath = original })
  process.execPath = runtime
  const server = { name: 'demo', enabled: true, command: 'npx', args: ['-y', 'github:example/fixture'],
    env: { EXAMPLE_MODE: 'private-marker' } }
  const resolve = (changes, rules) => resolveLaunch(root, { ...server, ...changes }, rules, { name: 'web', home })
  for (const flags of [['--allow-git', '--allow-scripts=fixture'], ['--allow-git=all', '--allow-scripts=*']]) {
    const args = ['-y', ...flags, 'github:example/fixture']
    assert.deepEqual((await resolve({ args })).args, [cli, ...args])
  }
  for (const args of [['-c', 'example'], ['--package', 'demo', 'sh'], ['--registry=x', 'demo'], ['../demo'], []]) {
    assert.deepEqual((await resolve({ args })).args, [cli, ...args])
  }
  const env = { NPM_CONFIG_CACHE: '/example/cache', NPM_CONFIG_PREFER_OFFLINE: 'true', NODE_OPTIONS: '--no-warnings',
    ELECTRON_RUN_AS_NODE: 'demo', NPM_CONFIG_SCRIPT_SHELL: 'demo', DYLD_INSERT_LIBRARIES: 'demo', GIT_CONFIG: 'demo' }
  assert.deepEqual((await resolve({ env })).env, env)
  const custom = await resolve({ env: { PATH: join(home, 'bin') } })
  assert.equal(custom.executable, executable)
  assert.deepEqual(custom.args, server.args)
  const rule = { root, executable, server: server.name, args: server.args, preset: 'standard', allowAgentTools: true }
  await assert.rejects(resolve({}, [rule]), /No trusted Host rule/)
  const launch = await resolve({}, [{ ...rule, envNames: ['EXAMPLE_MODE'] }])
  assert.equal(launch.executable, runtime)
  assert.deepEqual(launch.args, [cli, ...server.args])
  assert.equal(unchanged(launch), true)
  await writeFile(cli, 'changed inert fixture')
  assert.equal(unchanged(launch), false)
  await chmod(runtime, 0o720)
  assert.ok(unchanged(await resolve({})))
})

test('Desktop pins the Node beside npm npx without falling back to the Electron executable', async () => {
  await mkdir('.cache', { recursive: true })
  const home = await mkdtemp(join(process.cwd(), '.cache', 'desktop-npx-'))
  const root = join(home, 'workspace')
  const cli = join(home, 'node_modules/npm/bin/npx-cli.js')
  await mkdir(root)
  await mkdir(join(home, 'bin'))
  await mkdir(join(home, 'node_modules/npm/bin'), { recursive: true })
  await writeFile(cli, 'inert fixture', { mode: 0o700 })
  await symlink(cli, join(home, 'bin/npx'))
  const server = { name: 'demo', enabled: true, command: 'npx', args: ['-y', 'fixture'] }
  const resolve = () => resolveLaunch(root, server, undefined, { name: 'desktop', home })
  const fallback = await resolve()
  assert.equal(fallback.executable, join(home, 'bin/npx'))
  assert.deepEqual(fallback.args, server.args)
  const node = join(home, 'node')
  await writeFile(node, 'inert runtime', { mode: 0o700 })
  await symlink(node, join(home, 'bin/node'))
  const launch = await resolve()
  assert.equal(launch.executable, node)
  assert.deepEqual(launch.args, [cli, ...server.args])
  assert.equal(unchanged(launch), true)
  await writeFile(node, 'changed runtime')
  assert.equal(unchanged(launch), false)
})
