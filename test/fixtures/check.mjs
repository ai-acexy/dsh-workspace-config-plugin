import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { appendFile, mkdir, readFile, rename, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { activate } from '../../dist/mcp/activation.js'
import { readSnapshot } from '../../dist/config.js'
import { modelCalls, proofRoot, routes } from './web.mjs'

export const inject = ['agents', 'agentPresets', 'commands', 'mcpManager', 'workspaceRegistry', 'tools', 'systemPrompt',
  'agentDefaultModel', 'clientModules']

export async function apply(ctx, { profileName }) {
  const root = proofRoot(ctx)
  const handles = new Set()
  let stage = 'startup'
  let signal
  const step = label => {
    stage = label
    signal = AbortSignal.timeout(45000)
    console.info('CHECK ' + label)
  }
  async function timed(label, operation, handle) {
    const started = performance.now()
    try {
      return await operation()
    } finally {
      const services = handle && ctx.get('workspaceConfig').preview(handle.agent)?.services
      const times = services?.flatMap(item => item.elapsed ?? item.ms ?? []) ?? []
      console.info('CHECK timing ' + label + ' ms=' + Math.round(performance.now() - started) +
        (times.length ? ' service-ms=' + times.join(',') : ''))
    }
  }
  ctx.on('agent/error', ({ error }) => {
    const frames = error.stack?.split('\n').slice(1, 5).map(frame =>
      frame.match(/dsh-[\w-]+\/lib\/[\w-]+\.(?:js|mjs):\d+/)?.[0]).filter(Boolean)
    console.info('CHECK agent-error ' + stage + ' ' + error.name + ' ' + error.code + ' ' + frames?.join(' '))
  })
  async function create(id, preset = 'standard', previous, deny = [], cwd = join(root, id)) {
    const [owner] = await ctx.workspaceRegistry.findByMainDirectory(join(root, id))
    const options = {
      agentOptions: { provider: 'workspace-proof', model: 'workspace-proof' },
      async setup(scope) {
        installModelSelection(scope)
        await ctx.agentPresets.mount(scope, preset)
        if (deny.length) scope.tools.restrict({ deny })
      },
    }
    const handle = previous
      ? await ctx.agents.resume({ ...options, resumeSessionId: previous })
      : await ctx.agents.create({ ...options, meta: { cwd, agentPreset: preset } })
    handles.add(handle)
    if (!previous) await owner.attachSession(handle.agent.session.id)
    return handle
  }

  async function command({ agent }, name = 'proof-mcp', kind = 'success') {
    const response = await ctx.commands.execute(agent, '/' + name, [], signal)
    assert.equal(response?.result.kind, kind)
    return response.result.text
  }

  function panel({ agent }, action, target, reviewId) {
    const workspace = ctx.workspaceRegistry.resolveBySession(agent.session.id)
    return ctx.get('workspaceConfig').operate(agent, workspace.id, action, signal, target, reviewId)
  }

  async function request({ agent }, expectedHostServers, expectedResources = expectedHostServers) {
    const before = modelCalls.length
    agent.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Inspect test tools' }] }))
    await agent.whenIdle()
    assert.ok(modelCalls.length > before)
    const captured = modelCalls[before]
    if (expectedHostServers) {
      assert.deepEqual(captured.instructions, expectedHostServers)
      assert.deepEqual(captured.resources, expectedResources)
      assert.equal(captured.hasCatalog, expectedResources.length > 0)
    }
    return captured.names
  }

  async function call({ agent }, name, args = {}) {
    const calls = [{ type: 'tool-call', id: 'fixture', name, arguments: JSON.stringify(args) }]
    const { results } = await ctx.tools.execute({ agent, calls, signal })
    const { result } = results[0]
    if (result.isError) return 'blocked'
    const instance = JSON.stringify(result).match(/INSTANCE_([0-9a-f-]{36})/)?.[1]
    assert.ok(instance)
    return instance
  }

  async function failedReplacement(agent) {
    let state
    const launch = {
      name: 'shared', executable: process.execPath, root: join(root, 'A'),
      timeouts: { startupTimeoutMs: 10000, toolCallTimeoutMs: 60000, closeTimeoutMs: 5000 },
      args: [fileURLToPath(new URL('./server.mjs', import.meta.url)), 'INVALID'],
    }
    try {
      const outcome = await activate(agent, {
        names: ['shared'], launches: [launch], eligible: () => true,
        valid: () => true, recheck: async () => true,
      }, signal, value => { state = value })
      assert.equal(outcome.phase, 'degraded')
      assert.match(outcome.summary, /^degraded/)
      assert.doesNotMatch(outcome.summary, /MCP timeout/)
      assert.match(state.details(), /shared  startup failed/)
      assert.equal(ctx.tools.getRegistration('mcp__shared__ping', agent), undefined)
      const calls = [
        { type: 'tool-call', id: 'fail1', name: 'mcp__shared__ping', arguments: '{}' },
        { type: 'tool-call', id: 'fail2', name: 'read_mcp_resource', arguments: '{"server":"shared","uri":"proof://marker"}' },
      ]
      const { results } = await ctx.tools.execute({ agent, calls, signal })
      assert.deepEqual(results.map(call => call.result.isError), [true, true])
      let checks = 0
      await assert.rejects(activate(agent, {
        names: ['shared'], launches: [], previous: state, eligible: () => true,
        valid: () => true, recheck: async () => {
          await delay(5)
          assert.equal(ctx.tools.getRegistration('mcp__shared__ping', agent), undefined)
          return ++checks === 1
        },
      }, signal, () => assert.fail('Stale plan was published')), /Stale workspace plan/)
      assert.equal(checks, 2)
      assert.equal(await call({ agent }, 'mcp__shared__ping'), 'blocked')
    } finally {
      await state?.stop()
    }
  }

  async function waitFor(predicate, timeout = 5000) {
    const deadline = performance.now() + timeout
    while (performance.now() < deadline) {
      signal.throwIfAborted()
      if (await predicate()) return
      await delay(25)
    }
    console.info('CHECK wait-timeout ' + stage + ' ms=' + timeout)
    throw new Error('Condition unavailable')
  }

  async function checkLaunchWork(agent) {
    const launches = Array.from({ length: 4 }, (_, index) => ({
      name: 'probe' + index, root: join(root, 'I'), executable: join(root, 'home/.dsh/bin/proof-mcp'),
      args: [index === 0 ? 'FLAKY' : 'A'],
      timeouts: { startupTimeoutMs: 10000, toolCallTimeoutMs: 5000, closeTimeoutMs: 5000 },
    }))
    let state
    const checked = []
    try {
      const result = await activate(agent, {
        names: launches.map(item => item.name), launches, valid: () => true, eligible: () => true,
        recheck: async (targets = launches) => {
          checked.push(targets.map(item => item.name))
          return true
        },
      }, signal, value => { state = value })
      assert.equal(result.phase, 'degraded')
      assert.match(result.summary, /degraded connected=3/)
      // Bound the amount of work, independent of the machine's startup speed.
      assert.ok(checked.flat().length <= 3 * launches.length)
      for (const { name } of launches) assert.ok(checked.some(batch => batch.length === 1 && batch[0] === name))
      const healthy = await call({ agent }, 'mcp__probe1__ping')
      assert.notEqual(healthy, 'blocked')
      checked.length = 0
      await writeFile(join(root, 'I', 'recovered'), '')
      const retry = await state.retry(signal, 'probe0')
      assert.equal(retry.phase, 'ready')
      assert.match(retry.summary, /ready connected=4/)
      assert.ok(checked.length && checked.every(batch => batch.length === 1 && batch[0] === 'probe0'))
      assert.equal(await call({ agent }, 'mcp__probe1__ping'), healthy)
    } finally {
      await state?.stop()
    }
  }

  async function run() {
    step('profile-' + profileName)
    const profile = ctx.get('profileContext')
    assert.equal(profile.name, profileName)
    assert.equal(profile.dir, join(root, 'home/.dsh/profiles', profileName))
    const plugin = '@acexy/dsh-workspace-config-plugin'
    assert.ok(profile.startedBundles.includes(plugin))
    const client = ctx.clientModules.graph().entries.find(entry => entry.id === plugin)
    assert.ok(client?.immediately)
    const bundle = await ctx.clientModules.fetchBundle(new Request(new URL(client.url, 'http://127.0.0.1/')))
    assert.equal(bundle.status, 200)
    assert.ok((await bundle.text()).includes('/workspace-config'))
    assert.ok(ctx.get('workspaceConfig'))
    for (let i = 0; i < 100; i++) {
      if (ctx.workspaceRegistry.list().length >= 6 && ctx.mcpManager.list().length >= 2) break
      await delay(100)
    }
    await ctx.mcpManager.whenSettled(signal)
    const hostDefault = ctx.agentDefaultModel.currentSelection()
    const restart = existsSync(join(root, 'restart'))
    step(restart ? 'approval-after-restart' : 'approval-before-launch')
    const a = await create('A')
    const b = await create('B')
    const c = await create('C')
    const a2 = await create('A')
    const d = await create('D')
    const snapshot = handle => ctx.get('workspaceConfig').preview(handle.agent)
    async function decide(handle, action = 'once') {
      await waitFor(() => snapshot(handle)?.review)
      return panel(handle, action, undefined, snapshot(handle).review.id)
    }
    const decisions = join(profile.dir, 'workspace-config')
    assert.equal(existsSync(decisions), restart)
    if (!restart) {
      await waitFor(() => snapshot(a)?.review && snapshot(a2)?.review)
      const initial = snapshot(a).review
      assert.deepEqual(initial.items.map(item => [item.name, item.action]), [['shared', 'replace'], ['extra', 'add']])
      assert.equal(initial.root, join(root, 'A'))
      assert.equal(initial.items[0].executable, join(root, 'home/.dsh/bin/proof-mcp'))
      assert.deepEqual(initial.items[0].args, ['A'])
      assert.equal(await decide(a, 'later'), 'deferred')
      assert.ok(snapshot(a).review.deferred)
      assert.match(await panel(a, 'always', undefined, initial.id), /changed/)
      assert.match(await panel(a2, 'always', undefined, snapshot(a).review.id), /changed/)
      assert.match(await command(a, 'workspace reload'), /pending/)
      assert.ok(snapshot(a).review.deferred)
      const deferredTools = await request(a)
      assert.ok(deferredTools.includes('mcp__shared__host_only') && !deferredTools.includes('mcp__extra__ping'))
      assert.ok(snapshot(a).review.deferred)
      assert.ok(!(await request(a2)).includes('mcp__extra__ping'))
      assert.deepEqual(routes.at(-1), ['project-proof', 'model-A', 'high'])
      assert.ok(!existsSync(join(root, 'A/.proof-started')))
      assert.match(await decide(a), /ready connected=2/)
      assert.ok(existsSync(join(root, 'A/.proof-started')))
      step('approval-survives-formatting')
      await appendFile(join(root, 'A/.dsh/cordis.patch.yml'), '\n')
      assert.match(await command(a, 'workspace reload'), /ready connected=2/)
      assert.match(await command(a2, 'workspace reload'), /pending/)
      assert.ok(snapshot(a2).review && !existsSync(decisions))
      const sibling = await create('A')
      await waitFor(() => snapshot(sibling)?.review)
      assert.match(await decide(a2, 'always'), /ready connected=2/)
      await waitFor(() => snapshot(sibling)?.summary.includes('ready connected=2'))
      assert.equal(snapshot(sibling).review, undefined)
      assert.ok(existsSync(decisions))
    } else {
      step('profile-pause-after-restart')
      await waitFor(() => snapshot(d)?.paused)
      assert.notEqual(d.agent.model.current()?.model, 'model-D')
      assert.match(await panel(d, 'enable'), /ready/)
    }
    const ping = 'mcp__shared__ping'
    const extra = 'mcp__extra__ping'
    const visible = (handle, name) => !!ctx.tools.getRegistration(name, handle.agent)
    await waitFor(() => visible(a, extra) && visible(a2, extra) && !visible(b, ping))
    await Promise.all([a, a2, b].map(handle => handle.agent.whenIdle()))
    await waitFor(() => d.agent.model.current()?.model === 'model-D')
    const preview = handle => snapshot(handle)?.summary
    const tools = (handle, name) => snapshot(handle).services.find(item => item.name === name)?.tools
    step('blank-session-preview')
    console.info('CHECK previews ' + [a, b, c].map(preview).join(' | '))
    await waitFor(() => preview(a)?.includes('ready connected=2') && preview(b)?.includes('disabled=1') &&
      preview(c)?.includes('defaults'))
    const commands = ctx.commands.list(a.agent)
    assert.equal(commands.find(item => item.name === 'workspace')?.description, 'Workspace settings')
    const hint = () => ctx.commands.list(a.agent).find(item => item.name === 'workspace').input.hint
    if (snapshot(a).theme) {
      const active = snapshot(a).theme
      assert.deepEqual(snapshot(c).theme, active)
      assert.equal(hint(), '[reload | them disable]')
      assert.equal(await command(a, 'workspace them disable'), 'Workspace theme disabled.')
      assert.equal(hint(), '[reload | them enable]')
      assert.equal(snapshot(a).theme, undefined)
      assert.equal(snapshot(a2).theme, undefined)
      assert.equal(snapshot(c).theme, undefined)
      assert.equal(snapshot(a).paused, false)
      assert.equal(await command(a, 'workspace them enable'), 'Workspace theme enabled.')
      assert.deepEqual(snapshot(a).theme, active)
      assert.deepEqual(snapshot(a2).theme, active)
      assert.equal(hint(), '[reload | them disable]')
    } else {
      assert.equal(hint(), '[reload]')
      assert.equal(await command(a, 'workspace them enable', 'error'), 'Usage: /workspace [reload]')
    }
    assert.ok(!commands.some(item => item.name === 'workspace-config'))
    for (const action of ['enable', 'disable', 'revoke', 'retry', 'retry shared']) {
      const { result } = await ctx.commands.execute(a.agent, '/workspace ' + action, [], signal)
      assert.equal(result.kind, 'error')
      assert.equal(result.text, 'Usage: /workspace ' + hint())
    }
    assert.equal(snapshot(a).paused, false)
    assert.ok(snapshot(a).workspaceId)
    assert.ok(snapshot(d).workspaceId)
    assert.equal(snapshot(c).workspaceId, undefined)
    assert.deepEqual(snapshot(c).theme, snapshot(a).theme)
    assert.match(await ctx.get('workspaceConfig').operate(a.agent, snapshot(b).workspaceId, 'disable', signal), /unavailable/)
    assert.deepEqual(tools(a, 'shared').sort(), ['disconnect', 'ping'])
    assert.deepEqual(tools(a, 'extra').sort(), ['disconnect', 'ping'])
    assert.equal(tools(a, 'common'), undefined)
    assert.deepEqual(tools(b, 'shared'), [])
    assert.deepEqual(snapshot(c).services, [])
    assert.deepEqual(snapshot(d).services, [])
    for (const [handle, pattern] of [[a, /ready connected=2/], [b, /ready connected=0 disabled=1/], [c, /defaults/]]) {
      const status = await command(handle, 'workspace')
      console.info('CHECK ' + status)
      assert.match(status, pattern)
      assert.match(status, /common  inherited/)
      if (handle === b) assert.match(status, /shared  disabled/)
      if (handle === c) assert.match(status, /shared  inherited/)
    }
    step('model-only')
    const hostRoute = ['workspace-proof', 'workspace-proof', undefined]
    assert.match(await command(d, 'workspace'), /ready connected=0 disabled=0 model=workspace/)
    assert.ok((await request(d)).includes(ping))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-D', 'high'])
    assert.match(await command(a, 'workspace'), /model=workspace/)
    await request(c, ['common', 'shared'])
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.deepEqual(ctx.agentDefaultModel.currentSelection(), hostDefault)
    step('workspace-mcp-npx-env')
    const directory = join(root, 'E')
    const e = await create('E', 'standard', undefined, [], join(root, 'E-alias'))
    await waitFor(() => snapshot(e)?.review)
    assert.equal(e.agent.session.header.cwd, join(root, 'E-alias'))
    assert.equal(snapshot(e).review.root, directory)
    assert.deepEqual(snapshot(e).review.items[0].envNames, ['EXAMPLE_MODE', 'NPM_CONFIG_CACHE'])
    assert.doesNotMatch(JSON.stringify(snapshot(e)), /synthetic-private-value|fixture\/cache\/npm/)
    if (!restart) {
      step('model-before-mcp-ready')
      await waitFor(() => e.agent.model.current()?.model === 'model-A')
      assert.equal(visible(e, 'mcp__shared__disconnect'), false)
      await writeFile(join(directory, 'allow-connection'), '')
    }
    const e2 = await create('E')
    assert.match(await decide(e), /ready connected=1/)
    assert.match(await decide(e2), /ready connected=1/)
    await waitFor(() => [e, e2].every(handle => preview(handle)?.includes('ready connected=1')))
    assert.equal(new Set([await call(e, ping), await call(e2, ping), await call(c, ping), 'blocked']).size, 4)
    assert.ok(!(await request(e)).includes('mcp__shared__host_only'))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-A', 'high'])
    if (restart) {
      step('workspace-alias-changed')
      await rename(join(root, 'E-alias'), join(root, 'E-previous'))
      await symlink(join(root, 'F'), join(root, 'E-alias'))
      assert.equal(await call(e, ping), 'blocked')
      assert.notEqual(await call(e2, ping), 'blocked')
      step('cache-path-changed')
      const file = join(directory, '.dsh/cordis.patch.yml')
      const content = await readFile(file, 'utf8')
      await writeFile(file, content.replace('/fixture/cache/npm', '/fixture/changed-cache/npm'))
      assert.equal(await call(e2, ping), 'blocked')
      assert.match(await command(e2, 'workspace reload'), /pending/)
      assert.doesNotMatch(JSON.stringify(snapshot(e2)), /changed-cache/)
    }
    const remembered = { provider: 'project-proof', model: 'model-D', reasoningEffort: 'high' }
    const memoryRoot = join(root, 'G')
    if (!restart) {
      step('model-sync-new-file')
      await mkdir(memoryRoot)
      await ctx.workspaceRegistry.create(memoryRoot, 'Proof G')
      const g = await create('G')
      await waitFor(() => preview(g)?.includes('defaults'))
      assert.ok(!existsSync(join(memoryRoot, '.dsh')))
      g.agent.model.select(remembered)
      await waitFor(() => existsSync(join(memoryRoot, '.dsh/cordis.patch.yml')))
      assert.deepEqual((await readSnapshot(memoryRoot)).model, remembered)
      assert.ok(!existsSync(join(root, 'C/.dsh')))
      step('profile-pause-before-restart')
      assert.ok(existsSync(decisions))
      assert.equal(await panel(d, 'disable'), 'revoked')
      assert.ok(existsSync(decisions))
      const other = profileName === 'desktop' ? 'web' : 'desktop'
      assert.ok(!existsSync(join(profile.home, 'profiles', other, 'workspace-config')))
      return
    }
    step('model-sync-after-restart')
    const saved = await readSnapshot(memoryRoot)
    const g = await create('G')
    await waitFor(() => preview(g)?.includes('model=workspace'))
    assert.deepEqual(g.agent.model.current(), remembered)
    assert.ok(saved.unchanged())
    step('model-sync-rapid-changes')
    g.agent.model.select({ ...remembered, model: 'model-A' })
    g.agent.model.select({ provider: 'workspace-proof', model: 'workspace-proof' })
    await command(g, 'workspace')
    assert.deepEqual((await readSnapshot(memoryRoot)).model, { provider: 'workspace-proof', model: 'workspace-proof' })
    await panel(g, 'disable')
    g.agent.model.select(remembered)
    await command(g, 'workspace')
    assert.equal((await readSnapshot(memoryRoot)).model.model, 'workspace-proof')
    step('model-sync-preserve-mcp')
    const bPath = join(root, 'B/.dsh/cordis.patch.yml')
    const bSource = await readFile(bPath, 'utf8')
    b.agent.model.select(remembered)
    await command(b, 'workspace')
    const bSaved = await readSnapshot(join(root, 'B'))
    assert.deepEqual(bSaved.model, remembered)
    assert.deepEqual(JSON.parse(await readFile(bPath, 'utf8')).mcp, JSON.parse(bSource).mcp)
    assert.equal(await call(b, ping), 'blocked')
    b.agent.model.select({ provider: 'workspace-proof', model: 'workspace-proof' })
    await command(b, 'workspace')
    step('model-sync-invalid-patch')
    const invalidRoot = join(root, 'H')
    const invalidFile = join(invalidRoot, '.dsh/cordis.patch.yml')
    await mkdir(join(invalidRoot, '.dsh'), { recursive: true })
    await writeFile(invalidFile, '# preserve this\n- id: agent-default-model\n  config: {provider: project-proof, model: model-A}')
    await ctx.workspaceRegistry.create(invalidRoot, 'Proof H')
    const invalid = await create('H')
    await waitFor(() => preview(invalid)?.includes('inspection-failed'))
    invalid.agent.model.select(remembered)
    await waitFor(() => preview(invalid)?.includes('Workspace model not saved'))
    assert.equal(await readFile(invalidFile, 'utf8'), '# preserve this\n- id: agent-default-model\n  config: {provider: project-proof, model: model-A}')
    step('parallel-mcp-startup')
    assert.match(await command(c, 'workspace reload'), /defaults/)
    assert.match(await command(c, 'workspace'), /^Workspace settings: defaults\nMCP\n/)
    assert.match(await panel(b, 'retry', 'shared'), /No failed project MCP/)
    assert.equal(await call(b, ping), 'blocked')
    const f = await create('F')
    const loading = decide(f)
    // Hold one handshake until the healthy sibling is usable. The independent
    // timeout fixture can finish on either side of that event.
    try {
      await waitFor(() => existsSync(join(root, 'F', '.proof-waiting')) && visible(f, extra), 15000)
      assert.equal(snapshot(f).phase, 'starting')
      assert.equal(snapshot(f).services.find(s => s.name === 'search')?.state, 'starting')
    } finally {
      await writeFile(join(root, 'F', 'allow-failure'), '')
    }
    step('mcp-timeout')
    await waitFor(() => preview(f)?.includes('degraded'), 15000)
    assert.match(await loading, /degraded/)
    assert.match(preview(f), /MCP timeout: shared \(2500 ms\)/)
    assert.doesNotMatch(preview(c), /timeout/)
    assert.deepEqual(tools(f, 'shared'), [])
    assert.ok(tools(f, 'extra').includes('ping'))
    const report = await command(f, 'workspace')
    assert.match(report, /shared  timeout  2500 ms limit  \d+ ms elapsed/)
    assert.match(report, /extra  ready  \d+ ms/)
    assert.match(report, /common  inherited/)
    assert.equal(await call(f, ping), 'blocked')
    assert.match(report, /search  startup failed/)
    assert.match(report, /Retry failed servers in the Workspace MCP panel/)
    const healthy = await call(f, extra)
    const hostCommon = await call(f, 'mcp__common__ping')
    assert.notEqual(healthy, 'blocked')
    assert.notEqual(hostCommon, 'blocked')
    step('isolated-named-retry')
    await writeFile(join(root, 'F', 'recovered'), '')
    assert.match(await panel(f, 'enable'), /already enabled/)
    for (const name of ['extra', 'common', 'missing']) {
      assert.match(await panel(f, 'retry', name), /No failed project MCP/)
    }
    assert.equal(await call(f, ping), 'blocked')
    assert.match(await timed('retry', () => panel(f, 'retry', 'shared'), f), /degraded connected=2/)
    assert.doesNotMatch(preview(f), /timeout/)
    assert.match(preview(f), /MCP failed: search/)
    assert.ok(tools(f, 'shared').includes('ping'))
    const restored = await call(f, ping)
    assert.notEqual(restored, 'blocked')
    assert.equal(await call(f, extra), healthy)
    assert.equal(await call(f, 'mcp__search__ping'), 'blocked')
    step('retry-all-failures')
    assert.match(await panel(f, 'retry'), /ready connected=3/)
    assert.doesNotMatch(preview(f), /MCP failed/)
    assert.notEqual(await call(f, 'mcp__search__ping'), 'blocked')
    assert.equal(await call(f, extra), healthy)
    assert.equal(await call(f, ping), restored)
    assert.equal(await call(f, 'mcp__common__ping'), hostCommon)
    assert.match(await panel(f, 'retry'), /No failed project MCP/)
    step('model-sync-after-retry')
    f.agent.model.select(remembered)
    await command(f, 'workspace')
    assert.deepEqual((await readSnapshot(join(root, 'F'))).model, remembered)
    assert.equal(await call(f, extra), healthy)
    assert.equal(await call(f, ping), restored)
    step('explicit-reload')
    assert.match(await timed('reload', () => command(f, 'workspace reload'), f), /ready connected=3/)
    assert.notEqual(await call(f, extra), healthy)
    assert.notEqual(await call(f, ping), restored)
    assert.equal(await call(f, 'mcp__common__ping'), hostCommon)
    step('immediate-first-turn')
    const eager = await timed('create-and-attach', () => create('B'))
    const early = await request(eager, ['common'])
    assert.ok(early.includes('mcp__common__ping'))
    assert.ok(!early.some(name => name.startsWith('mcp__shared__')))
    assert.deepEqual(routes.at(-1), hostRoute)
    await waitFor(() => preview(eager)?.includes('ready connected=0 disabled=1'))
    assert.ok(!(await request(eager)).includes(ping))
    step('immediate-automatic-model-and-tools')
    const automatic = await create('A')
    const initial = await request(automatic, ['common'], ['common', 'extra', 'shared'])
    assert.ok(initial.includes(extra) && !initial.includes('mcp__shared__host_only'))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-A', 'high'])
    step('explicit-model-and-resume')
    const choice = { provider: 'workspace-proof', model: 'workspace-proof' }
    const beforeSelection = await call(automatic, ping)
    const siblingBefore = await call(a2, ping)
    automatic.agent.model.select(choice)
    await request(automatic)
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.match(await command(automatic, 'workspace'), /model=session/)
    const afterSelection = await readSnapshot(join(root, 'A'))
    assert.deepEqual(afterSelection.model, choice)
    assert.equal(await call(automatic, ping), beforeSelection)
    assert.equal(await call(a2, ping), siblingBefore)
    assert.equal(a2.agent.model.current().model, 'model-A')
    const fresh = await create('A')
    await waitFor(() => preview(fresh)?.includes('model=workspace'))
    assert.deepEqual(fresh.agent.model.current(), choice)
    assert.ok(afterSelection.unchanged())
    const previousId = automatic.agent.session.id
    await automatic.dispose()
    handles.delete(automatic)
    const continued = await create('A', 'standard', previousId)
    step('resume-explicit-model')
    await waitFor(() => preview(continued)?.includes('model=session'))
    await request(continued)
    assert.deepEqual(routes.at(-1), hostRoute)
    await continued.dispose()
    handles.delete(continued)
    step('model-revocation')
    const preselected = await create('D')
    preselected.agent.model.select(choice)
    await request(preselected)
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.match(await command(preselected, 'workspace'), /model=session/)
    await panel(d, 'disable')
    const revoked = await create('D')
    await request(revoked)
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.equal(d.agent.model.current().model, 'model-D')
    step('restricted-tools')
    const restricted = await create('B', 'chat')
    assert.match(await command(restricted, 'workspace reload', 'error'), /policy/)
    const limited = await create('A', 'standard', undefined, ['mcp__shared__host_only'])
    assert.match(await command(limited, 'workspace reload', 'error'), /restricted tool namespace/)
    assert.equal(visible(limited, extra), false)
    step('restricted-resources')
    const resources = ['read_mcp_resource', 'list_mcp_resources', 'list_mcp_resource_templates']
    const limitedResources = await create('A', 'standard', undefined, resources)
    await limitedResources.agent.whenIdle()
    for (const name of resources) assert.equal(visible(limitedResources, name), false)
    const readCommon = handle => call(handle, 'read_mcp_resource', { server: 'common', uri: 'proof://marker' })
    assert.equal(await readCommon(limitedResources), 'blocked')
    assert.notEqual(await readCommon(c), 'blocked')
    // The Agent can be idle before its asynchronous workspace check finishes.
    await waitFor(() => snapshot(limitedResources)?.phase === 'blocked' &&
      preview(limitedResources)?.includes('restricted tool namespace'))
    const limitedNew = await create('A', 'standard', undefined, [extra])
    await limitedNew.agent.whenIdle()
    await waitFor(() => snapshot(limitedNew)?.phase === 'blocked' && !visible(limitedNew, extra))
    assert.equal(await call(limitedNew, extra), 'blocked')
    assert.equal(await call(limitedNew, ping), 'blocked')
    step('live-restrictions')
    for (const name of [ping, extra, 'read_mcp_resource']) {
      const guarded = await create('A')
      await waitFor(() => preview(guarded)?.startsWith('ready'))
      const lift = guarded.agent.ctx.tools.restrict({ deny: [name] })
      try {
        assert.equal(await (name === 'read_mcp_resource' ? readCommon(guarded) : call(guarded, name)), 'blocked')
        await waitFor(() => !visible(guarded, name))
        assert.equal(snapshot(guarded).phase, 'blocked')
        assert.deepEqual(snapshot(guarded).services, [])
      } finally {
        lift()
      }
      assert.match(await command(guarded, 'workspace reload'), /ready connected=2/)
      await guarded.dispose()
      handles.delete(guarded)
    }
    step('independent-host-restart')
    const beforeRestart = await call(a, extra)
    assert.notEqual(beforeRestart, 'blocked')
    await ctx.mcpManager.restart('common')
    await ctx.mcpManager.whenSettled(signal)
    await command(a, 'workspace')
    await a.agent.whenIdle()
    assert.equal(await call(a, extra), beforeRestart)
    step('concurrent')
    const [one, two, disabled, inherited] = await Promise.all([a, a2, b, c].map(handle => command(handle)))
    assert.match(one, /^A plan=replace MARKER_A blocked MARKER_A RESOURCE_A visible visible WORKSPACE_FIXTURE_A listed=true common=true$/)
    assert.equal(one, two)
    assert.match(disabled, /^B plan=disable (blocked ){6}listed=false common=true$/)
    assert.match(inherited, /^C plan=inherit MARKER_HOST MARKER_HOST blocked RESOURCE_HOST visible visible WORKSPACE_FIXTURE_HOST listed=true common=true$/)
    const [first, second, global] = await Promise.all([a, a2, c].map(handle => call(handle, ping)))
    assert.equal(new Set([first, second, global, 'blocked']).size, 4)
    step('model-capture')
    const firstA = await request(a2)
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-A', 'high'])
    assert.ok(firstA.includes('mcp__extra__ping') && !firstA.includes('mcp__shared__host_only'))
    const firstB = await request(b, ['common'])
    assert.ok(firstB.includes('mcp__common__ping') && !firstB.some(name => name.startsWith('mcp__shared__')))
    step('disabled-instruction-provider')
    let evaluated = 0
    const remove = ctx.systemPrompt.section({
      name: 'mcp:shared', order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS'),
      text: () => { evaluated++; return 'Synthetic provider' },
    })
    try {
      await ctx.systemPrompt.assemble({ scope: b.agent })
      assert.equal(evaluated, 0)
      await ctx.systemPrompt.assemble({ scope: c.agent })
      assert.equal(evaluated, 1)
    } finally {
      remove()
    }
    const patch = join(root, 'B/.dsh/cordis.patch.yml')
    const original = await readFile(patch)
    step('all-host-servers-disabled')
    await writeFile(patch, JSON.stringify({ mcp: { shared: false, common: false } }))
    const none = await create('B')
    assert.deepEqual(await request(none, []), [])
    assert.equal(await call(none, 'read_mcp_resource', { server: 'common', uri: 'proof://marker' }), 'blocked')
    assert.ok(visible(c, ping) && visible(c, 'mcp__common__ping'))
    await none.dispose()
    handles.delete(none)
    await writeFile(patch, original)
    await waitFor(async () => (await command(b, 'workspace')).includes('disabled=1'))
    step('changed-patch')
    // Truncating the live file can briefly restore defaults before the malformed patch is visible.
    const invalidPatch = patch + '.next'
    await writeFile(invalidPatch, '- id: mcp-manager\n  config: {}')
    await rename(invalidPatch, patch)
    assert.match(await command(b, 'workspace'), /suspended.*inspection-failed: .*Cordis patch lists are unsupported/)
    assert.ok(!(await request(b)).includes('mcp__shared__ping'))
    await writeFile(patch, '{}')
    await waitFor(async () => (await command(b, 'workspace')).includes('defaults'))
    assert.ok((await request(b)).includes('mcp__shared__host_only'))
    await writeFile(patch, original)
    await waitFor(async () => (await command(b, 'workspace')).includes('ready'))
    step('release-inactive-mask')
    await writeFile(patch, JSON.stringify({ mcp: { absent: false } }))
    assert.match(await command(b, 'workspace reload'), /defaults|ready/)
    assert.equal(await call(b, ping), global)
    await waitFor(async () => (await command(eager, 'workspace')).includes('defaults'))
    assert.equal(await call(eager, ping), global)
    await writeFile(patch, original)
    await waitFor(async () => (await command(b, 'workspace')).includes('ready'))
    assert.equal(await call(b, ping), 'blocked')
    assert.match(await panel(b, 'disable'), /revoked/)
    assert.ok((await request(b)).includes('mcp__shared__host_only'))
    step('disconnect')
    a.agent.model.select(choice)
    const extraBefore = await call(a, extra)
    const modelBefore = a.agent.model.current()
    assert.equal(await call(a, 'mcp__shared__disconnect'), first)
    for (let i = 0; i < 100 && ctx.tools.getRegistration(ping, a.agent); i++) await delay(25)
    assert.equal(ctx.tools.getRegistration(ping, a.agent), undefined)
    assert.match(preview(a), /degraded/)
    assert.equal(await call(a, ping), 'blocked')
    assert.equal(await call(a, 'read_mcp_resource', { server: 'shared', uri: 'proof://marker' }), 'blocked')
    assert.equal(await call(a2, ping), second)
    assert.equal(await call(c, ping), global)
    step('explicit-recovery')
    assert.match(preview(a), /MCP disconnected: shared/)
    assert.deepEqual(tools(a, 'shared'), [])
    assert.match(await panel(a, 'retry'), /ready connected=2/)
    assert.deepEqual(a.agent.model.current(), modelBefore)
    assert.equal(await call(a, 'read_mcp_resource', { server: 'extra', uri: 'proof://marker' }), extraBefore)
    assert.equal(await call(a, extra), extraBefore)
    const recovered = await call(a, ping)
    assert.ok(![first, second, global, 'blocked'].includes(recovered))
    assert.equal(await call(a2, ping), second)
    assert.equal(await call(c, ping), global)
    step('agent-disposal')
    await a.agent.whenIdle()
    await a.dispose()
    handles.delete(a)
    assert.equal(await command(a2), two)
    assert.equal(await command(c), inherited)
    step('resume-without-terminal')
    const resumed = await create('A', 'standard', a.agent.session.id)
    assert.notEqual(resumed.agent, a.agent)
    await waitFor(() => visible(resumed, extra))
    await resumed.agent.whenIdle()
    assert.equal(await command(resumed), one)
    assert.notEqual(await call(resumed, ping), first)
    step('changed-launch')
    const aPatch = join(root, 'A/.dsh/cordis.patch.yml')
    const aConfig = JSON.parse(await readFile(aPatch, 'utf8'))
    aConfig.mcp.extra.args.push('changed')
    await writeFile(aPatch, JSON.stringify(aConfig))
    assert.equal(await call(a2, ping), 'blocked')
    await command(a2, 'workspace')
    await waitFor(() => snapshot(a2)?.review)
    const staleId = snapshot(a2).review.id
    aConfig.mcp.extra.args.push('updated')
    await writeFile(aPatch, JSON.stringify(aConfig))
    assert.match(await panel(a2, 'always', undefined, staleId), /changed/)
    await waitFor(() => snapshot(a2)?.review?.items.some(item => item.args.includes('updated')))
    assert.match(await decide(a2, 'always'), /ready connected=2/)
    await waitFor(() => preview(a2)?.includes('ready connected=2') && visible(a2, extra))
    await command(resumed, 'workspace')
    assert.notEqual(await call(a2, ping), second)
    await waitFor(() => visible(resumed, extra))
    await resumed.agent.whenIdle()
    step('changed-policy')
    const lift = resumed.agent.ctx.tools.restrict({ deny: ['proof_visibility'] })
    try {
      assert.equal(await call(resumed, ping), 'blocked')
      assert.match(await panel(resumed, 'retry'), /Workspace changed/)
      assert.match(await command(resumed, 'workspace reload'), /ready connected=2/)
    } finally {
      lift()
    }
    step('changed-executable')
    await appendFile(join(root, 'home/.dsh/bin/proof-mcp'), '\n// Revised test fixture\n')
    assert.equal(await call(a2, ping), 'blocked')
    assert.match(await command(a2, 'workspace reload'), /pending/)
    assert.match(await decide(a2, 'always'), /ready connected=2/)
    assert.equal(await call(c, ping), global)
    step('workspace-revocation')
    await panel(a2, 'disable')
    assert.match(preview(resumed), /revoked/)
    assert.ok(snapshot(a2).paused && snapshot(resumed).paused)
    assert.deepEqual(snapshot(a2).services, [])
    assert.match(await panel(a2, 'retry'), /No active project MCP/)
    assert.match(await command(a2, 'workspace reload'), /revoked/)
    assert.ok(snapshot(a2).paused)
    const pausedSibling = await create('A')
    for (const handle of [a2, resumed, pausedSibling]) {
      assert.equal(await call(handle, ping), global)
      assert.equal(visible(handle, extra), false)
      assert.match(await command(handle, 'workspace'), /revoked/)
    }
    step('failed-replacement')
    await failedReplacement(a2.agent)
    assert.equal(ctx.tools.getRegistration(ping, a2.agent), ctx.tools.getRegistration(ping, c.agent))
    step('approval-during-sibling-resume')
    aConfig.mcp.common = false
    await writeFile(aPatch, JSON.stringify(aConfig))
    assert.match(await panel(a2, 'enable'), /pending/)
    // Approve immediately. A sibling may still be preparing its own pending plan.
    assert.match(await decide(a2, 'always'), /ready connected=2 disabled=1/)
    for (const sibling of [resumed, pausedSibling]) {
      await waitFor(() => preview(sibling)?.includes('ready connected=2 disabled=1'))
      assert.equal(snapshot(sibling).review, undefined)
      assert.equal(await call(sibling, 'mcp__common__ping'), 'blocked')
    }
    assert.equal(snapshot(a2).paused, false)
    assert.equal(snapshot(resumed).paused, false)
    assert.equal(await call(a2, 'mcp__common__ping'), 'blocked')
    assert.ok(![global, 'blocked'].includes(await call(a2, ping)))
    await panel(a2, 'disable')
    step('authorized-project-launcher')
    const folder = join(root, 'C/.dsh')
    await mkdir(folder)
    await symlink(process.execPath, join(folder, 'local-mcp'))
    const shared = { command: 'proof-mcp', args: ['A'] }
    const common = false
    const local = {
      transport: 'stdio', command: 'local-mcp',
      args: ['--no-warnings', fileURLToPath(new URL('./server.mjs', import.meta.url)), 'A'],
      env: { PATH: '.dsh', NODE_OPTIONS: '--no-warnings' },
    }
    await writeFile(join(folder, 'cordis.patch.yml'), JSON.stringify({ mcp: { shared: local, common } }))
    assert.match(await command(c, 'workspace reload'), /pending/)
    assert.equal(snapshot(c).review.items[0].executable, join(folder, 'local-mcp'))
    assert.deepEqual(snapshot(c).review.items[0].args, local.args)
    assert.match(await decide(c), /ready connected=1 disabled=1/)
    assert.ok(!(await request(c)).includes('mcp__shared__host_only'))
    assert.equal(await call(c, 'mcp__common__ping'), 'blocked')
    assert.ok(visible(a2, 'mcp__common__ping'))
    step('mixed-blocked-launch')
    const missing = { command: './missing-fixture', args: ['A'] }
    await writeFile(join(folder, 'cordis.patch.yml'), JSON.stringify({
      mcp: { shared: missing, common },
    }))
    const mixed = await create('C')
    assert.match(await command(mixed, 'workspace reload'), /executable unavailable/)
    assert.ok(!(await request(mixed)).includes('mcp__common__ping'))
    assert.equal(await call(mixed, 'mcp__common__ping'), 'blocked')
    assert.equal(await call(mixed, ping), global)
    step('ambiguous-name-isolated')
    await writeFile(join(folder, 'cordis.patch.yml'), JSON.stringify({
      model: { provider: 'project-proof', id: 'model-A', reasoningEffort: 'high' },
      mcp: { shared: false, bad__name: shared, extra: shared },
    }))
    const selective = await create('C')
    await waitFor(() => snapshot(selective)?.review)
    assert.deepEqual(snapshot(selective).review.items.map(item => item.name), ['extra'])
    assert.equal(snapshot(selective).services.find(s => s.name === 'bad__name')?.state, 'blocked')
    assert.equal(selective.agent.model.current().model, 'model-A')
    assert.equal(await call(selective, ping), 'blocked')
    assert.match(await decide(selective), /degraded connected=1 disabled=1.*bad__name: ambiguous/)
    assert.notEqual(await call(selective, extra), 'blocked')
    assert.equal(await call(selective, ping), 'blocked')
    assert.equal(await call(selective, 'mcp__bad__name__ping'), 'blocked')
    await panel(mixed, 'disable')
    assert.ok(visible(mixed, 'mcp__common__ping') && visible(c, 'mcp__common__ping'))
    step('model-with-blocked-mcp')
    await writeFile(join(root, 'D/.dsh/cordis.patch.yml'), JSON.stringify({
      model: { provider: 'project-proof', id: 'model-D', reasoningEffort: 'high' },
      mcp: { remote: { url: 'https://example.invalid' }, extra: missing },
    }))
    const partial = await create('D')
    const status = await panel(partial, 'enable')
    assert.match(status, /degraded .*model=workspace.*mcp\.remote: HTTP is unsupported.*executable unavailable/)
    assert.ok(!(await request(partial)).includes(extra))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-D', 'high'])
    step('unsupported-effort')
    await writeFile(join(root, 'D/.dsh/cordis.patch.yml'), JSON.stringify({
      model: { provider: 'project-proof', id: 'model-D', reasoningEffort: 'unsupported' },
    }))
    const invalidModel = await create('D')
    assert.match(await command(invalidModel, 'workspace reload'), /degraded .*model=unavailable/)
    assert.equal(snapshot(invalidModel).phase, 'degraded')
    assert.equal(snapshot(invalidModel).modelUnavailable, true)
    assert.deepEqual(invalidModel.agent.model.current(), choice)
    assert.deepEqual(ctx.agentDefaultModel.currentSelection(), hostDefault)
    await writeFile(join(root, 'D/.dsh/cordis.patch.yml'), JSON.stringify({
      model: { provider: 'project-proof', id: 'model-D', reasoningEffort: 'unsupported' },
      mcp: { shared: missing },
    }))
    assert.match(await command(invalidModel, 'workspace reload'), /model=unavailable/)
    assert.equal(snapshot(invalidModel).modelUnavailable, true)
    assert.equal(snapshot(invalidModel).services[0].state, 'fallback')
    invalidModel.agent.model.select(remembered)
    await command(invalidModel, 'workspace')
    assert.equal(snapshot(invalidModel).modelUnavailable, false)
    step('blocked-only')
    const dPatch = join(root, 'D/.dsh/cordis.patch.yml')
    await writeFile(dPatch, JSON.stringify({ mcp: {
      only: missing,
    } }))
    const denied = await create('D')
    await denied.agent.whenIdle()
    assert.equal(snapshot(denied).phase, 'blocked')
    assert.deepEqual(snapshot(denied).services, [{ name: 'only', state: 'blocked', tools: [] }])
    assert.match(await command(denied, 'workspace'), /executable unavailable/)
    step('disable-during-startup')
    await writeFile(dPatch, JSON.stringify({ mcp: {
      shared: { command: 'proof-mcp', args: ['SLOW'], startupTimeoutMs: 10000 },
    } }))
    const pending = await create('D')
    const launching = decide(pending)
    await waitFor(() => snapshot(pending)?.services.some(item => item.state === 'starting'))
    assert.equal(snapshot(pending).phase, 'starting')
    const stopping = panel(pending, 'disable')
    await waitFor(() => snapshot(pending)?.paused)
    assert.equal(await stopping, 'revoked')
    await launching
    await pending.agent.whenIdle()
    assert.equal(await call(pending, ping), global)
    assert.equal(snapshot(pending).phase, 'paused')
    step('offline-peer')
    const removeOffline = ctx.mcpManager.register('offline', {
      transport: 'stdio', command: process.execPath, cwd: root, reconnect: { enabled: false },
      args: [fileURLToPath(new URL('./server.mjs', import.meta.url)), 'FLAKY'], startupTimeoutMs: 2000,
    })
    try {
      await ctx.mcpManager.whenSettled(signal)
      assert.equal(ctx.mcpManager.list().find(s => s.name === 'offline')?.status.state, 'failed')
      for (const offline of [false, shared]) {
        await writeFile(dPatch, JSON.stringify({
          model: { provider: 'project-proof', id: 'model-D' },
          mcp: { shared: false, offline, extra: shared },
        }))
        const independent = await create('D')
        await independent.agent.whenIdle()
        if (snapshot(independent).paused) await panel(independent, 'enable')
        await decide(independent)
        await waitFor(() => snapshot(independent).services.some(s => s.name === 'extra' && s.state === 'ready'))
        assert.equal(independent.agent.model.current()?.model, 'model-D')
        assert.equal(await call(independent, ping), 'blocked')
        assert.notEqual(await call(independent, extra), 'blocked')
        assert.equal(snapshot(independent).services.find(s => s.name === 'offline')?.state, offline ? 'blocked' : 'disabled')
      }
    } finally {
      await removeOffline()
    }
    step('direct-reload-invalid-and-repair')
    const project = join(root, 'I')
    const file = join(project, '.dsh', 'cordis.patch.yml')
    await mkdir(join(project, '.dsh'), { recursive: true })
    async function replacePatch(value) {
      await writeFile(file + '.next', typeof value === 'string' ? value : JSON.stringify(value))
      await rename(file + '.next', file)
    }
    const tracked = { command: 'proof-mcp', args: ['A', 'track'] }
    const working = { mcp: { shared: tracked, extra: tracked } }
    await replacePatch(working)
    await ctx.workspaceRegistry.create(project, 'Proof I')
    const direct = await create('I')
    assert.match(await decide(direct), /ready connected=2/)
    await direct.agent.whenIdle()
    const pids = (await readFile(join(project, '.proof-pids'), 'utf8')).trim().split('\n').map(Number)
    const stopped = pid => {
      assert.ok(Number.isInteger(pid) && pid > 1)
      try { process.kill(pid, 0) } catch (error) { return error.code === 'ESRCH' }
      return false
    }
    assert.equal(pids.filter(pid => !stopped(pid)).length, 2)
    await replacePatch('mcp: [')
    // Status queries and model steps trigger a separate inspection. Check reload on its own first.
    assert.match(await command(direct, 'workspace reload', 'error'), /inspection-failed/)
    assert.ok(snapshot(direct).inspectionFailed)
    assert.equal(snapshot(direct).phase, 'suspended')
    assert.ok(!visible(direct, extra) && !visible(direct, ping))
    await waitFor(() => pids.every(stopped))
    assert.equal(await call(direct, ping), 'blocked')
    const nextTools = await request(direct)
    assert.ok(!nextTools.includes(extra) && !nextTools.some(name => name.startsWith('mcp__shared__')))
    await replacePatch(working)
    assert.match(await command(direct, 'workspace reload'), /ready connected=2/)
    assert.equal(snapshot(direct).inspectionFailed, false)
    assert.equal(snapshot(direct).phase, 'ready')
    assert.ok(visible(direct, extra))

    step('replacement-fallback-versus-mask')
    await replacePatch({ mcp: { shared: missing } })
    assert.match(await command(direct, 'workspace reload'), /shared  blocked/)
    assert.equal(snapshot(direct).services[0].state, 'blocked')
    assert.equal(await call(direct, ping), 'blocked')
    const fallbackSession = await create('I')
    await waitFor(() => snapshot(fallbackSession)?.services.length)
    assert.equal(snapshot(fallbackSession).services[0].state, 'fallback')
    assert.match(await command(fallbackSession, 'workspace'), /shared  fallback/)
    assert.equal(await call(fallbackSession, ping), global)
    await replacePatch({ model: { provider: 'project-proof', id: 'model-A' },
      mcp: { shared: { url: 'https://example.invalid' } } })
    assert.match(await command(fallbackSession, 'workspace reload'), /shared  fallback/)
    assert.equal(await call(fallbackSession, ping), global)
    await replacePatch({ mcp: { shared: false } })
    assert.match(await command(fallbackSession, 'workspace reload'), /disabled=1/)
    await replacePatch({ mcp: { shared: missing } })
    assert.match(await command(fallbackSession, 'workspace reload'), /shared  blocked/)
    assert.equal(await call(fallbackSession, ping), 'blocked')

    step('empty-reload-and-stale-toggle')
    await replacePatch({})
    assert.match(await command(direct, 'workspace reload'), /defaults/)
    assert.equal(snapshot(direct).workspaceId, undefined)
    assert.equal(await panel(direct, 'disable'), 'Workspace unavailable.')
    assert.equal(await call(direct, ping), global)
    direct.agent.model.select(remembered)
    await waitFor(async () => (await readSnapshot(project)).model?.model === remembered.model)
    await waitFor(() => snapshot(direct)?.phase === 'ready')
    await command(fallbackSession, 'workspace reload')
    assert.equal(await panel(fallbackSession, 'disable'), 'revoked')
    step('resume-after-malformed-config')
    const pausedId = snapshot(fallbackSession).workspaceId
    await replacePatch('mcp: [')
    assert.match(await panel(fallbackSession, 'enable'), /inspection-failed/)
    assert.equal(snapshot(fallbackSession).workspaceId, pausedId)
    assert.equal(snapshot(fallbackSession).paused, true)
    assert.equal(snapshot(fallbackSession).inspectionFailed, true)
    await replacePatch({})
    assert.equal(await panel(fallbackSession, 'enable'), 'defaults')
    assert.equal(snapshot(fallbackSession).inspectionFailed, false)
    assert.equal(snapshot(fallbackSession).workspaceId, undefined)
    step('bounded-start-and-targeted-retry')
    await command(direct, 'workspace')
    await direct.agent.whenIdle()
    await checkLaunchWork(direct.agent)
  }

  async function runAndClose() {
    try {
      await run()
    } finally {
      for (const handle of handles) await handle.dispose()
    }
  }
  const timer = setTimeout(() => {
    runAndClose().then(() => console.info('CHECK passed'), error => {
      const line = error.stack?.split('\n').find(s => s.includes('/fixtures/check.mjs:'))?.match(/check\.mjs:\d+/)?.[0]
      const reason = error.message.match(/already has active work|MCP cleanup unconfirmed|Stale workspace plan|MCP activation failed|already disposed|expired|inactive|unavailable|Activation cancelled|Agent interrupted|Agent disposed|Access withdrawn/i)?.[0]
      const location = error.stack?.split('\n').slice(1, 5).map(frame =>
        frame.match(/[\w-]+\.(?:js|mjs):\d+/)?.[0]).filter(Boolean).join(' ')
      console.info('CHECK failed ' + stage + ' ' + error.name + ' ' + line + ' ' + reason + ' ' + location)
    })
  }, 800)
  ctx.effect(() => () => clearTimeout(timer))
}
