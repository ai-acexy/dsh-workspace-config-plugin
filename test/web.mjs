import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdir, mkdtemp, readFile, realpath, symlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const project = fileURLToPath(new URL('..', import.meta.url))
const check = process.argv.includes('--check')
const desktop = process.argv.includes('--desktop')
if (desktop && process.argv.includes('--package')) {
  throw new Error('The npm CLI package check only manages the isolated Web profile')
}
const profileName = desktop ? 'desktop' : 'web'
const cache = join(project, '.cache')
await mkdir(cache, { recursive: true })
if (await realpath(cache) !== cache) throw new Error('Expected a local test directory')
const root = await mkdtemp(join(cache, 'workspace-proof-'))
const home = join(root, 'home')
const dshHome = join(home, '.dsh')
const profile = join(dshHome, 'profiles', profileName)
const cli = join(project, 'node_modules/@deepseek-ai/dsh/lib/bin.js')
const desktopHost = join(project, 'test/fixtures/desktop.mjs')

// Give the test Host its own home and working tree. Never forward developer credentials.
const options = {
  cwd: root,
  env: {
    HOME: home,
    DSH_HOME: dshHome,
    DSH_TELEMETRY_DISABLED: '1',
    PATH: dirname(process.execPath) + ':/usr/bin:/bin:/usr/sbin:/sbin',
    LANG: 'en_US.UTF-8',
  },
}

await mkdir(home)
const init = desktop ? [desktopHost, '--init'] : [cli, '--profile', 'web', '--dump-default-config']
const setup = spawnSync(process.execPath, init, {
  ...options, stdio: ['ignore', 'ignore', 'inherit'],
})
if (setup.status !== 0) throw new Error('Could not initialize the disposable ' + profileName + ' profile')
const manifestPath = join(profile, 'package.json')
const plugin = '@acexy/dsh-workspace-config-plugin'
if (process.argv.includes('--package')) {
  const { installPackage } = await import('./package.mjs')
  await installPackage({ project, cli, profile, plugin, options })
} else {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  manifest.dsh.profile.bundles.push(plugin)
  const local = join(profile, 'node_modules', plugin)
  await mkdir(local, { recursive: true })
  if (desktop) {
    // Stage the actual archive without installing packages or invoking Desktop's private CLI.
    const npmCache = execFileSync('npm', ['config', 'get', 'cache'], { encoding: 'utf8' }).trim()
    const filename = execFileSync('npm', [
      'pack', '--offline', '--ignore-scripts', '--silent', '--cache', npmCache, '--pack-destination', root,
    ], { ...options, cwd: project, encoding: 'utf8' }).trim()
    if (!/^[\w.-]+\.tgz$/.test(filename)) throw new Error('Expected a local plugin archive')
    const archive = join(root, filename)
    execFileSync('tar', ['-xzf', archive, '--strip-components=1', '-C', local], options)
    manifest.dependencies[plugin] = 'file:' + archive
    console.info('CHECK desktop-archive')
  } else {
    manifest.dependencies[plugin] = 'file:' + project
    for (const name of ['dist', 'client.js', 'package.json', 'cordis.patch.yml']) {
      await symlink(join(project, name), join(local, name))
    }
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2))
}

const config = { debug: true }
await mkdir(join(dshHome, 'bin'), { recursive: true })
const executable = join(dshHome, 'bin', 'proof-mcp')
const fixture = pathToFileURL(join(project, 'test/fixtures/server.mjs')).href
await writeFile(executable, '#!/usr/bin/env node\n' +
  'process.getBuiltinModule("node:fs").appendFileSync(".proof-started", "1")\n' +
  'import(' + JSON.stringify(fixture) + ')\n', { mode: 0o700 })
{
  // Never run npm or fetch packages during the npx integration check.
  let npx = join(dshHome, 'bin/npx')
  if (desktop) {
    // Reproduce the npm link layout with a local launcher and the isolated runner's Node.
    const cli = join(dshHome, 'fixture/node_modules/npm/bin/npx-cli.js')
    await mkdir(dirname(cli), { recursive: true })
    await symlink(cli, npx)
    await writeFile(join(dshHome, 'bin/node'), '#!/bin/sh\nexec node "$@"\n', { mode: 0o700 })
    npx = cli
  }
  await writeFile(npx, `#!/usr/bin/env node
if (process.argv.slice(2).join(' ') !== '-y --fetch-retries=0 --allow-git=all --allow-scripts=fixture github:example/fixture' ||
    process.env.NPM_CONFIG_CACHE !== '/fixture/cache/npm' ||
    process.env.EXAMPLE_MODE !== 'synthetic-private-value') process.exit(1)
process.argv[2] = 'A'
async function start() {
  if (${check}) {
    const { existsSync } = await import('node:fs')
    const { setTimeout } = await import('node:timers/promises')
    for (let i = 0; !existsSync('allow-connection'); i++) {
      if (i === 300) process.exit(1)
      await setTimeout(25)
    }
  }
  await import(${JSON.stringify(fixture)})
}
start()
`, { mode: 0o700 })
  await mkdir(join(root, 'E/.dsh'), { recursive: true })
  await symlink(join(root, 'E'), join(root, 'E-alias'))
  await writeFile(join(root, 'E/.dsh/cordis.patch.yml'), JSON.stringify({
    model: { provider: 'project-proof', id: 'model-A', reasoningEffort: 'high' },
    mcp: {
      shared: {
        command: 'npx', args: ['-y', '--fetch-retries=0', '--allow-git=all', '--allow-scripts=fixture', 'github:example/fixture'],
        env: { EXAMPLE_MODE: 'synthetic-private-value', NPM_CONFIG_CACHE: '/fixture/cache/npm' },
      },
    },
  }))
}
await mkdir(join(root, 'F/.dsh'), { recursive: true })
await writeFile(join(root, 'F/.dsh/cordis.patch.yml'), JSON.stringify({
  mcp: {
    shared: { command: 'proof-mcp', args: ['SLOW'], startupTimeoutMs: 2500 },
    search: { command: 'proof-mcp', args: check ? ['FLAKY', 'gate'] : ['FLAKY'] },
    extra: { command: 'proof-mcp', args: ['A'] },
  },
}))
const fixtures = (check ? ['web', 'live', 'check'] : ['web', 'live']).map(name => ({
  id: 'proof-' + name,
  name: join(project, 'test/fixtures', name + '.mjs'),
  config: name === 'check' ? { profileName } : undefined,
}))
await writeFile(join(profile, 'cordis.patch.yml'), JSON.stringify([
  { id: 'workspace-config', config },
  { id: 'agent-default-model', config: { provider: 'workspace-proof', model: 'workspace-proof' } },
  { insert: fixtures },
]))
for (const id of ['A', 'B', 'C', 'D']) {
  await mkdir(join(root, id))
  if (id === 'C') continue
  const entry = { command: 'proof-mcp', args: [id] }
  const mcp = id === 'A' ? { shared: entry, extra: entry } : { shared: false }
  await mkdir(join(root, id, '.dsh'))
  await writeFile(join(root, id, '.dsh/cordis.patch.yml'), JSON.stringify({
    mcp: id === 'D' ? undefined : mcp,
    model: id === 'B' ? undefined : { provider: 'project-proof', id: 'model-' + id, reasoningEffort: 'high' },
  }))
}
const args = desktop ? [desktopHost] : [cli, 'web', '--no-open', '--host', '127.0.0.1', '--port', '34781']
if (!check) {
  console.info('Isolated ' + profileName + ' profile using the Web interface.')
  console.info('Open Proof A–F. Run /workspace and /proof-mcp to inspect.')
  const host = spawnSync(process.execPath, args, { ...options, stdio: 'inherit' })
  process.exitCode = host.status ?? 1
} else {
  async function runHost() {
    const web = spawn(process.execPath, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    let passed = false
    const deadline = setTimeout(() => web.kill('SIGTERM'), 60000)
    for (const input of [web.stdout, web.stderr]) {
      createInterface({ input }).on('line', line => {
        if (!/^(CHECK |PROOF |workspace-config seq=|dsh: startup failed)/.test(line)) return
        // Bound a stalled stage without imposing one startup budget on the whole suite.
        if (line.startsWith('CHECK ')) deadline.refresh()
        console.info(line)
        if (line === 'CHECK passed' || line.startsWith('CHECK failed ')) {
          passed = line === 'CHECK passed'
          web.kill('SIGINT')
        }
      })
    }
    await new Promise(resolve => web.once('close', resolve))
    clearTimeout(deadline)
    return passed
  }
  if (!await runHost()) {
    process.exitCode = 1
  } else {
    await mkdir(join(root, 'restart'))
    console.info('CHECK restarting-' + profileName)
    if (!await runHost()) process.exitCode = 1
  }
}
