import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { installModelSelection } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { activate } from '../../dist/activation.js'
import { readSnapshot } from '../../dist/config.js'
import { modelCalls, proofRoot, routes } from './web.mjs'

export const inject = ['agents', 'agentPresets', 'commands', 'mcpManager', 'workspaceRegistry', 'tools', 'agentDefaultModel']

export async function apply(ctx) {
  const root = proofRoot(ctx)
  const handles = new Set()
  let stage = 'startup'
  const step = label => { stage = label; console.info('CHECK ' + label) }
  const signal = AbortSignal.timeout(45000)
  ctx.on('agent/error', ({ error }) => {
    const frames = error.stack?.split('\n').slice(1, 5).map(frame =>
      frame.match(/dsh-[\w-]+\/lib\/[\w-]+\.(?:js|mjs):\d+/)?.[0]).filter(Boolean)
    console.info('CHECK agent-error ' + stage + ' ' + error.name + ' ' + error.code + ' ' + frames?.join(' '))
  })
  async function create(id, preset = 'standard', previous, restricted = false) {
    const cwd = join(root, id)
    const [owner] = await ctx.workspaceRegistry.findByMainDirectory(cwd)
    const options = {
      agentOptions: { provider: 'workspace-proof', model: 'workspace-proof' },
      async setup(scope) {
        installModelSelection(scope)
        await ctx.agentPresets.mount(scope, preset)
        if (restricted) scope.tools.restrict({ deny: ['mcp__shared__host_only'] })
      },
    }
    const handle = previous
      ? await ctx.agents.resume({ ...options, resumeSessionId: previous })
      : await ctx.agents.create({ ...options, meta: { cwd, agentPreset: preset } })
    handles.add(handle)
    if (!previous) await owner.attachSession(handle.agent.session.id)
    return handle
  }

  async function command({ agent }, name = 'proof-mcp') {
    const response = await ctx.commands.execute(agent, '/' + name, [], signal)
    assert.equal(response?.result.kind, 'success')
    return response.result.text
  }

  async function request({ agent }) {
    const before = modelCalls.length
    agent.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Inspect test tools' }] }))
    await agent.whenIdle()
    assert.ok(modelCalls.length > before)
    return modelCalls[before]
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
        names: ['shared'], launches: [launch],
        valid: () => true, recheck: async () => true,
      }, signal, value => { state = value })
      assert.match(outcome, /^degraded/)
      assert.doesNotMatch(outcome, /MCP timeout/)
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
        names: ['shared'], launches: [], previous: state,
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

  async function waitFor(predicate) {
    for (let i = 0; i < 200; i++) {
      if (await predicate()) return
      await delay(25)
    }
    throw new Error('Condition unavailable')
  }

  async function run() {
    for (let i = 0; i < 100; i++) {
      if (ctx.workspaceRegistry.list().length >= 6 && ctx.mcpManager.list().length >= 2) break
      await delay(100)
    }
    await ctx.mcpManager.whenSettled(signal)
    const hostDefault = ctx.agentDefaultModel.currentSelection()
    const restart = existsSync(join(root, 'restart'))
    step(restart ? 'automatic-restart' : 'auto-activate')
    const a = await create('A')
    const b = await create('B')
    const c = await create('C')
    const a2 = await create('A')
    const d = await create('D')
    const ping = 'mcp__shared__ping'
    const extra = 'mcp__extra__ping'
    const visible = (handle, name) => !!ctx.tools.getRegistration(name, handle.agent)
    await waitFor(() => visible(a, extra) && visible(a2, extra) && !visible(b, ping))
    await Promise.all([a, a2, b].map(handle => handle.agent.whenIdle()))
    await waitFor(() => d.agent.model.current()?.model === 'model-D')
    const preview = handle => ctx.commands.list(handle.agent).find(cmd => cmd.name === 'workspace-config')?.description
    step('blank-session-preview')
    console.info('CHECK previews ' + [a, b, c].map(preview).join(' | '))
    await waitFor(() => preview(a)?.includes('ready connected=2') && preview(b)?.includes('disabled=1') &&
      preview(c)?.includes('defaults'))
    for (const [handle, pattern] of [[a, /ready connected=2/], [b, /ready connected=0 disabled=1/], [c, /defaults/]]) {
      const status = await command(handle, 'workspace-config')
      console.info('CHECK ' + status)
      assert.match(status, pattern)
      assert.match(status, /common  inherited/)
      if (handle === b) assert.match(status, /shared  disabled/)
      if (handle === c) assert.match(status, /shared  inherited/)
    }
    step('model-only')
    const hostRoute = ['workspace-proof', 'workspace-proof', undefined]
    assert.match(await command(d, 'workspace-config'), /ready connected=0 disabled=0 model=workspace/)
    assert.ok((await request(d)).includes(ping))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-D', 'high'])
    assert.match(await command(a, 'workspace-config'), /model=workspace/)
    await request(c)
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.deepEqual(ctx.agentDefaultModel.currentSelection(), hostDefault)
    step('workspace-mcp-npx-env')
    const directory = join(root, 'E')
    const e = await create('E')
    if (!restart) {
      step('model-before-mcp-ready')
      await waitFor(() => e.agent.model.current()?.model === 'model-A')
      assert.equal(visible(e, 'mcp__shared__disconnect'), false)
      await writeFile(join(directory, 'allow-connection'), '')
    }
    const e2 = await create('E')
    await waitFor(() => [e, e2].every(handle => preview(handle)?.includes('ready connected=1')))
    assert.equal(new Set([await call(e, ping), await call(e2, ping), await call(c, ping), 'blocked']).size, 4)
    assert.ok(!(await request(e)).includes('mcp__shared__host_only'))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-A', 'high'])
    if (restart) {
      const file = join(directory, '.dsh/cordis.patch.yml')
      const content = await readFile(file, 'utf8')
      await writeFile(file, content.replace('synthetic-private-value', 'changed-private-value'))
      assert.equal(await call(e, ping), 'blocked')
    }
    assert.ok(!existsSync(join(root, 'home/.dsh/profiles/web/workspace-config')))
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
    await command(g, 'workspace-config')
    assert.deepEqual((await readSnapshot(memoryRoot)).model, { provider: 'workspace-proof', model: 'workspace-proof' })
    await command(g, 'workspace-config revoke')
    g.agent.model.select(remembered)
    await command(g, 'workspace-config')
    assert.equal((await readSnapshot(memoryRoot)).model.model, 'workspace-proof')
    step('model-sync-preserve-mcp')
    const bPath = join(root, 'B/.dsh/cordis.patch.yml')
    const bSource = await readFile(bPath, 'utf8')
    b.agent.model.select(remembered)
    await command(b, 'workspace-config')
    const bSaved = await readSnapshot(join(root, 'B'))
    assert.deepEqual(bSaved.model, remembered)
    assert.deepEqual(JSON.parse(await readFile(bPath, 'utf8')).mcp, JSON.parse(bSource).mcp)
    assert.equal(await call(b, ping), 'blocked')
    b.agent.model.select({ provider: 'workspace-proof', model: 'workspace-proof' })
    await command(b, 'workspace-config')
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
    assert.match(await command(c, 'workspace-config reload'), /defaults/)
    assert.match(await command(b, 'workspace-config retry shared'), /No failed project MCP/)
    assert.equal(await call(b, ping), 'blocked')
    const f = await create('F')
    await waitFor(() => visible(f, extra) && preview(f)?.includes('starting'))
    assert.doesNotMatch(preview(f), /timeout/)
    step('mcp-timeout')
    await waitFor(() => preview(f)?.includes('degraded'))
    assert.match(preview(f), /MCP timeout: shared \(2500 ms\)/)
    assert.doesNotMatch(preview(c), /timeout/)
    const report = await command(f, 'workspace-config')
    assert.match(report, /shared  timeout  2500 ms limit  \d+ ms elapsed/)
    assert.match(report, /extra  ready  \d+ ms/)
    assert.match(report, /common  inherited/)
    assert.equal(await call(f, ping), 'blocked')
    assert.match(report, /search  startup failed/)
    assert.match(report, /Use \/workspace-config retry/)
    const healthy = await call(f, extra)
    const hostCommon = await call(f, 'mcp__common__ping')
    assert.notEqual(healthy, 'blocked')
    assert.notEqual(hostCommon, 'blocked')
    step('isolated-named-retry')
    await writeFile(join(root, 'F', 'recovered'), '')
    assert.match(await command(f, 'workspace-config enable'), /already enabled/)
    for (const name of ['extra', 'common', 'missing']) {
      assert.match(await command(f, 'workspace-config retry ' + name), /No failed project MCP/)
    }
    assert.equal(await call(f, ping), 'blocked')
    assert.match(await command(f, 'workspace-config retry shared'), /degraded connected=2/)
    assert.doesNotMatch(preview(f), /timeout/)
    assert.match(preview(f), /MCP failed: search/)
    const restored = await call(f, ping)
    assert.notEqual(restored, 'blocked')
    assert.equal(await call(f, extra), healthy)
    assert.equal(await call(f, 'mcp__search__ping'), 'blocked')
    step('retry-all-failures')
    assert.match(await command(f, 'workspace-config retry'), /ready connected=3/)
    assert.doesNotMatch(preview(f), /MCP failed/)
    assert.notEqual(await call(f, 'mcp__search__ping'), 'blocked')
    assert.equal(await call(f, extra), healthy)
    assert.equal(await call(f, ping), restored)
    assert.equal(await call(f, 'mcp__common__ping'), hostCommon)
    assert.match(await command(f, 'workspace-config retry'), /No failed project MCP/)
    step('model-sync-after-retry')
    f.agent.model.select(remembered)
    await command(f, 'workspace-config')
    assert.deepEqual((await readSnapshot(join(root, 'F'))).model, remembered)
    assert.equal(await call(f, extra), healthy)
    assert.equal(await call(f, ping), restored)
    step('explicit-reload')
    assert.match(await command(f, 'workspace-config reload'), /ready connected=3/)
    assert.notEqual(await call(f, extra), healthy)
    assert.notEqual(await call(f, ping), restored)
    assert.equal(await call(f, 'mcp__common__ping'), hostCommon)
    step('immediate-first-turn')
    const eager = await create('B')
    const early = await request(eager)
    assert.ok(early.includes('mcp__common__ping'))
    assert.ok(!early.includes(ping))
    assert.deepEqual(routes.at(-1), hostRoute)
    await waitFor(() => preview(eager)?.includes('ready connected=0 disabled=1'))
    assert.ok(!(await request(eager)).includes(ping))
    step('immediate-automatic-model-and-tools')
    const automatic = await create('A')
    const initial = await request(automatic)
    assert.ok(initial.includes(extra) && !initial.includes('mcp__shared__host_only'))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-A', 'high'])
    step('explicit-model-and-resume')
    const choice = { provider: 'workspace-proof', model: 'workspace-proof' }
    const beforeSelection = await call(automatic, ping)
    const siblingBefore = await call(a2, ping)
    automatic.agent.model.select(choice)
    await request(automatic)
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.match(await command(automatic, 'workspace-config'), /model=session/)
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
    assert.match(await command(preselected, 'workspace-config'), /model=session/)
    await command(d, 'workspace-config revoke')
    const revoked = await create('D')
    await request(revoked)
    assert.deepEqual(routes.at(-1), hostRoute)
    assert.equal(d.agent.model.current().model, 'model-D')
    step('restricted-tools')
    const restricted = await create('B', 'chat')
    assert.match(await command(restricted, 'workspace-config reload'), /policy/)
    const limited = await create('A', 'standard', undefined, true)
    assert.match(await command(limited, 'workspace-config reload'), /restricted tool namespace/)
    assert.equal(visible(limited, extra), false)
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
    const firstB = await request(b)
    assert.ok(firstB.includes('mcp__common__ping') && !firstB.some(name => name.startsWith('mcp__shared__')))
    step('changed-patch')
    const patch = join(root, 'B/.dsh/cordis.patch.yml')
    const original = await readFile(patch)
    await writeFile(patch, '- id: mcp-manager\n  config: {}')
    assert.match(await command(b, 'workspace-config'), /suspended.*inspection-failed: .*Cordis patch lists are unsupported/)
    assert.ok(!(await request(b)).includes('mcp__shared__ping'))
    await writeFile(patch, '{}')
    await waitFor(async () => (await command(b, 'workspace-config')).includes('defaults'))
    assert.ok((await request(b)).includes('mcp__shared__host_only'))
    await writeFile(patch, original)
    await waitFor(async () => (await command(b, 'workspace-config')).includes('ready'))
    assert.match(await command(b, 'workspace-config revoke'), /revoked/)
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
    assert.match(await command(a, 'workspace-config retry'), /ready connected=2/)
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
    await command(a2, 'workspace-config')
    await waitFor(() => preview(a2)?.includes('ready connected=2') && visible(a2, extra))
    await command(resumed, 'workspace-config')
    assert.notEqual(await call(a2, ping), second)
    await waitFor(() => visible(resumed, extra))
    await resumed.agent.whenIdle()
    step('changed-policy')
    const lift = resumed.agent.ctx.tools.restrict({ deny: ['proof_visibility'] })
    try {
      assert.equal(await call(resumed, ping), 'blocked')
      assert.match(await command(resumed, 'workspace-config retry'), /Workspace changed/)
      assert.match(await command(resumed, 'workspace-config reload'), /ready connected=2/)
    } finally {
      lift()
    }
    step('changed-executable')
    await appendFile(join(root, 'home/.dsh/bin/proof-mcp'), '\n// Revised test fixture\n')
    assert.equal(await call(a2, ping), 'blocked')
    assert.match(await command(a2, 'workspace-config reload'), /ready connected=2/)
    assert.equal(await call(c, ping), global)
    step('workspace-revocation')
    await command(a2, 'workspace-config revoke')
    assert.match(preview(resumed), /revoked/)
    assert.match(await command(a2, 'workspace-config retry'), /No active project MCP/)
    assert.match(await command(a2, 'workspace-config reload'), /revoked/)
    for (const handle of [a2, resumed, await create('A')]) {
      assert.equal(await call(handle, ping), global)
      assert.equal(visible(handle, extra), false)
      assert.match(await command(handle, 'workspace-config'), /revoked/)
    }
    step('failed-replacement')
    await failedReplacement(a2.agent)
    assert.equal(ctx.tools.getRegistration(ping, a2.agent), ctx.tools.getRegistration(ping, c.agent))
    step('mixed-automatic')
    aConfig.mcp.common = false
    await writeFile(aPatch, JSON.stringify(aConfig))
    assert.match(await command(a2, 'workspace-config enable'), /ready connected=2 disabled=1/)
    await waitFor(() => preview(resumed)?.includes('ready connected=2 disabled=1'))
    assert.equal(await call(resumed, 'mcp__common__ping'), 'blocked')
    assert.equal(await call(a2, 'mcp__common__ping'), 'blocked')
    assert.ok(![global, 'blocked'].includes(await call(a2, ping)))
    await command(a2, 'workspace-config revoke')
    step('no-terminal')
    const folder = join(root, 'C/.dsh')
    await mkdir(folder)
    const shared = { command: 'proof-mcp', args: ['A'] }
    const common = false
    await writeFile(join(folder, 'cordis.patch.yml'), JSON.stringify({ mcp: { shared, common } }))
    assert.match(await command(c, 'workspace-config reload'), /ready connected=1 disabled=1/)
    assert.ok(!(await request(c)).includes('mcp__shared__host_only'))
    assert.equal(await call(c, 'mcp__common__ping'), 'blocked')
    assert.ok(visible(a2, 'mcp__common__ping'))
    step('mixed-blocked-launch')
    await writeFile(join(folder, 'cordis.patch.yml'), JSON.stringify({
      mcp: { shared: { ...shared, command: 'npx', args: ['-c', 'fixture'] }, common },
    }))
    const mixed = await create('C')
    assert.match(await command(mixed, 'workspace-config reload'), /blocked by Host policy/)
    assert.ok(!(await request(mixed)).includes('mcp__common__ping'))
    assert.equal(await call(mixed, 'mcp__common__ping'), 'blocked')
    assert.equal(await call(mixed, ping), global)
    await command(mixed, 'workspace-config revoke')
    assert.ok(visible(mixed, 'mcp__common__ping') && visible(c, 'mcp__common__ping'))
    step('model-with-blocked-mcp')
    await writeFile(join(root, 'D/.dsh/cordis.patch.yml'), JSON.stringify({
      model: { provider: 'project-proof', id: 'model-D', reasoningEffort: 'high' },
      mcp: { remote: { url: 'https://example.invalid' }, extra: { ...shared, env: { NODE_OPTIONS: 'blocked' } } },
    }))
    const partial = await create('D')
    const status = await command(partial, 'workspace-config enable')
    assert.match(status, /degraded .*model=workspace.*mcp\.remote: HTTP is unsupported.*Reserved env name/)
    assert.ok(!(await request(partial)).includes(extra))
    assert.deepEqual(routes.at(-1), ['project-proof', 'model-D', 'high'])
    step('unsupported-effort')
    await writeFile(join(root, 'D/.dsh/cordis.patch.yml'), JSON.stringify({
      model: { provider: 'project-proof', id: 'model-D', reasoningEffort: 'unsupported' },
    }))
    const invalidModel = await create('D')
    assert.match(await command(invalidModel, 'workspace-config reload'), /degraded .*model=unavailable/)
    assert.deepEqual(invalidModel.agent.model.current(), choice)
    assert.deepEqual(ctx.agentDefaultModel.currentSelection(), hostDefault)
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
