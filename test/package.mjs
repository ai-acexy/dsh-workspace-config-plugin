import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { INSTALL_ANCHOR } from '@deepseek-ai/dsh/profile-boot'
import { createRuntimeResolution, loadProfileDirectory } from '@deepseek-ai/dsh-app-boot'

// Only the disposable profile gets pnpm dependencies. Keep the runtime environment unchanged.
export async function installPackage({ project, cli, profile, plugin, options }) {
  const root = options.cwd
  const pnpm = spawnSync('/usr/bin/which', ['pnpm'], { encoding: 'utf8' }).stdout.trim()
  assert.ok(pnpm, 'The DSH plugin command requires pnpm on PATH')
  const env = {
    ...options.env,
    PATH: options.env.PATH + ':' + dirname(pnpm),
    npm_config_cache: spawnSync('npm', ['config', 'get', 'cache'], { encoding: 'utf8' }).stdout.trim(),
    XDG_CACHE_HOME: join(root, 'cache'),
    XDG_DATA_HOME: join(root, 'data'),
    XDG_CONFIG_HOME: join(root, 'config'),
    PNPM_HOME: join(root, 'pnpm'),
    pnpm_config_store_dir: join(root, 'store'),
  }
  assert.ok(env.npm_config_cache, 'Expected the configured npm cache')
  function run(cwd, exe, args) {
    const result = spawnSync(exe, args, { cwd, env, encoding: 'utf8', timeout: 180000 })
    if (result.status !== 0) {
      const message = (result.stdout + '\n' + result.stderr).split('\n')
        .filter(line => /ERR_|Error|not found|incompatible|failed|denied|missing peer|unmet peer/i.test(line))
        .filter(line => !/token|login|auth|password/i.test(line)).slice(-4).join('\n')
      throw new Error(message || result.error?.code || 'Package command failed')
    }
    return result.stdout.trim()
  }
  const read = async file => JSON.parse(await readFile(file, 'utf8'))
  const pack = cwd => join(root, run(cwd, 'npm', ['pack', '--ignore-scripts', '--silent', '--pack-destination', root]))
  const current = pack(project)
  const staging = join(root, 'staging')
  await mkdir(staging)
  run(staging, 'tar', ['-xzf', current, '--strip-components=1'])
  const manifest = await read(join(staging, 'package.json'))
  const previous = '0.0.0-test.1'
  await writeFile(join(staging, 'package.json'), JSON.stringify({ ...manifest, version: previous }))
  const older = pack(staging)
  const before = await read(join(profile, 'package.json'))
  const bundles = before.dsh.profile.bundles
  async function change(label, archive, version) {
    console.info('CHECK package-' + label)
    run(root, process.execPath, [cli, 'plugin', '--profile', 'web', ...(archive ? ['add', './' + basename(archive)] : ['remove', plugin])])
    const installed = await read(join(profile, 'package.json'))
    assert.deepEqual(installed.dsh.profile.bundles, archive ? [...bundles, plugin] : bundles)
    const config = run(root, process.execPath, [cli, '--profile', 'web', '--dump-config'])
    assert.equal(config.includes(plugin), !!archive)
    if (archive) {
      assert.equal((await read(join(profile, 'node_modules', plugin, 'package.json'))).version, version)
    } else {
      assert.ok(!installed.dependencies?.[plugin])
    }
  }
  await change('install', older, previous)
  await change('upgrade', current, manifest.version)
  await change('remove')
  await change('reinstall', current, manifest.version)

  // Peers may be absent from pnpm's profile, but DSH must supply each one at runtime.
  console.info('CHECK package-peers')
  run(profile, pnpm, ['peers', 'check'])
  const runtime = await createRuntimeResolution({
    installAnchor: INSTALL_ANCHOR,
    home: env.DSH_HOME,
    profile: loadProfileDirectory('dsh', profile, INSTALL_ANCHOR),
  })
  for (const name of Object.keys(manifest.peerDependencies)) {
    assert.equal(manifest.peerDependenciesMeta?.[name]?.optional, true, name)
    assert.ok(!runtime.localPackageNames.includes(name), name)
    assert.deepEqual(runtime.entries.filter(entry => entry.name === name).map(entry => entry.scope), ['installation'], name)
  }
}
