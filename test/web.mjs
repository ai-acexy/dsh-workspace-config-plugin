import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdir, mkdtemp, readFile, realpath, symlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const project = fileURLToPath(new URL('..', import.meta.url))
const cache = join(project, '.cache')
await mkdir(cache, { recursive: true })
if (await realpath(cache) !== cache) throw new Error('Expected a local test directory')
const root = await mkdtemp(join(cache, 'workspace-proof-'))
const home = join(root, 'home')
const dshHome = join(home, '.dsh')
const profile = join(dshHome, 'profiles/web')
const cli = join(project, 'node_modules/@deepseek-ai/dsh/lib/bin.js')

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
const setup = spawnSync(process.execPath, [cli, '--profile', 'web', '--dump-default-config'], {
  ...options, stdio: ['ignore', 'ignore', 'inherit'],
})
if (setup.status !== 0) throw new Error('Could not initialize the disposable Web profile')
const manifestPath = join(profile, 'package.json')
const plugin = '@acexy/dsh-workspace-config-plugin'
if (process.argv.includes('--package')) {
  const { installPackage } = await import('./package.mjs')
  await installPackage({ project, cli, profile, plugin, options })
} else {
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  manifest.dsh.profile.bundles.push(plugin)
  manifest.dependencies[plugin] = 'file:' + project
  const local = join(profile, 'node_modules', plugin)
  await mkdir(local, { recursive: true })
  for (const name of ['dist', 'package.json', 'cordis.patch.yml']) {
    await symlink(join(project, name), join(local, name))
  }
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2))
}

const check = process.argv.includes('--check')
const config = { debug: true }
await mkdir(join(dshHome, 'bin'), { recursive: true })
const executable = join(dshHome, 'bin', 'proof-mcp')
const fixture = pathToFileURL(join(project, 'test/fixtures/server.mjs')).href
await writeFile(executable, '#!/usr/bin/env node\nimport(' + JSON.stringify(fixture) + ')\n', { mode: 0o700 })
const fixtures = (check ? ['web', 'live', 'check'] : ['web', 'live']).map(name => ({
  id: 'proof-' + name,
  name: join(project, 'test/fixtures', name + '.mjs'),
}))
await writeFile(join(profile, 'cordis.patch.yml'), JSON.stringify([
  { id: 'workspace-config', config },
  { insert: fixtures },
]))
for (const id of ['A', 'B', 'C', 'D']) {
  await mkdir(join(root, id))
  if (id === 'C') continue
  const entry = {
    transport: 'stdio', command: 'proof-mcp', args: [id], startupTimeoutMs: 30000, env: {},
    toolLoading: 'eager', reconnect: { enabled: false },
  }
  const servers = id === 'A' ? { shared: entry, extra: entry } : { shared: { ...entry, enabled: false } }
  await mkdir(join(root, id, '.dsh'))
  await writeFile(join(root, id, '.dsh/cordis.patch.yml'), JSON.stringify([
    ...(id === 'D' ? [] : [{ id: 'mcp-manager', config: { servers } }]),
    ...(id === 'B' ? [] : [{
      id: 'agent-default-model',
      config: { provider: 'project-proof', model: 'model-' + id, reasoningEffort: 'high' },
    }]),
  ]))
}
const args = [cli, 'web', '--no-open', '--host', '127.0.0.1', '--port', '34781']
if (!check) {
  console.info('Select Workspace Proof. Review A in the Host terminal. Run /workspace-config and /proof-mcp to inspect.')
  const web = spawnSync(process.execPath, args, { ...options, stdio: 'inherit' })
  process.exitCode = web.status ?? 1
} else {
  async function runHost() {
    const web = spawn(process.execPath, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    let passed = false
    const deadline = setTimeout(() => web.kill('SIGTERM'), 60000)
    for (const input of [web.stdout, web.stderr]) {
      createInterface({ input }).on('line', line => {
        if (!/^(CHECK |PROOF |workspace-config seq=|dsh: startup failed)/.test(line)) return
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
    console.info('CHECK restarting-web')
    if (!await runHost()) process.exitCode = 1
  }
}
