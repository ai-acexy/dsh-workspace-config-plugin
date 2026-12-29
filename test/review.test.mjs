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
  await writeFile(executable, 'changed inert fixture')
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
  for (const command of ['sh', 'node', 'npm', 'python3']) {
    await assert.rejects(resolveLaunch(root, { ...server, command }, [{ ...rule, executable: join(base, command) }]),
      /No trusted Host rule/)
  }
})

test('validate npx package arguments and env names without running packages', async t => {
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
  const resolve = (changes, rules) => resolveLaunch(root, { ...server, ...changes }, rules, home)
  for (const flags of [['--allow-git', '--allow-scripts=fixture'], ['--allow-git=all', '--allow-scripts=*']]) {
    const args = ['-y', ...flags, 'github:example/fixture']
    assert.deepEqual((await resolve({ args })).args, [cli, ...args])
  }
  for (const args of [['-c', 'example'], ['--package', 'demo', 'sh'], ['--registry=x', 'demo'], ['../demo'], []]) {
    await assert.rejects(resolve({ args }), /Unsupported npx/)
  }
  for (const key of ['Path', 'NODE_OPTIONS', 'NPM_CONFIG_SCRIPT_SHELL', 'DYLD_INSERT_LIBRARIES']) {
    await assert.rejects(resolve({ env: { [key]: 'demo' } }), /Reserved env/)
  }
  const rule = { root, executable, server: server.name, args: server.args, preset: 'standard', allowAgentTools: true }
  await assert.rejects(resolve({}, [rule]), /No trusted Host rule/)
  const launch = await resolve({}, [{ ...rule, envNames: ['EXAMPLE_MODE'] }])
  assert.equal(launch.executable, runtime)
  assert.deepEqual(launch.args, [cli, ...server.args])
  assert.equal(unchanged(launch), true)
  await writeFile(cli, 'changed inert fixture')
  assert.equal(unchanged(launch), false)
  await chmod(runtime, 0o720)
  await assert.rejects(resolve({}), /Unsafe executable/)
})
