import assert from 'node:assert/strict'
import { campaigns } from '../dist/themes/index.js'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'

const script = await readFile(new URL('../dist/client.js', import.meta.url), 'utf8')

function setup() {
  let source
  let messages
  let active = 'en'
  let generation = {}
  const views = new Map()
  const sessions = new Map()
  const slots = new Map()
  let match
  let cleanup
  const states = []
  const React = {
    createContext: () => ({ Provider: 'provider' }),
    useContext: () => match,
    useLayoutEffect: setup => { cleanup = setup() },
    useMemo: compute => compute(),
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: initial => [states.length ? states.shift() : initial, () => {}],
    useRef: current => ({ current }),
    useEffect() {},
  }
  const ctx = {
    locale: {
      register(_, values) { messages = values },
      getLocale: () => ({ active }),
      bind: () => (key, params) => messages[active][key].replace(/\{(\w+)\}/g, (_, name) => params[name]),
    },
    effect: setup => setup(),
    slots: { inject(_, install) { install() }, register({ name }, component) { slots.set(name, component) } },
    remote: { $on() {} },
    inputTriggers: { registerSource(value) { source = value } },
    sessions: { binding: id => sessions.get(id), subagentAddress: () => undefined },
    connection: {
      generation: { getSnapshot: () => generation, subscribe() {} },
      rpc: { async call(channel, method, id) {
        assert.equal(channel, '/workspace-config')
        assert.equal(method, 'list')
        return { ok: true, value: await views.get(id) }
      } },
    },
  }
  runInNewContext(script, { window: { __ModuleLoader__: {
    load({ factory }) {
      factory(id => {
        assert.equal(id, 'react', 'Use only the public browser module table')
        return React
      }).apply(ctx)
    },
  } } })
  const signal = new AbortController().signal
  const notice = slots.get('conversation.input.dock')
  const candidates = (sessionId, query = '') => source.candidates({ sessionId }, { query, signal })
  const set = (id, services) => {
    if (!sessions.has(id)) sessions.set(id, { session: { getSnapshot: () => ({ openState: 'open' }) } })
    views.set(id, { services })
  }
  return {
    source, candidates, signal, set, messages,
    close(id) { sessions.get(id).session.getSnapshot = () => ({ openState: 'closed' }) },
    renderNotice(data, ...panelState) {
      states.push({ workspaceSession: 'A', workspaceId: 'project', services: [], ...data }, ...panelState)
      return notice({ workspaceSession: 'A', t: ctx.locale.bind() })
    },
    frame(hero, overlay) {
      match = slots.get('conversation.hero.frame')({ hero }).props.value
      match.overlay = overlay
      match.confirm = session => { match.confirmed = session }
    },
    mark(session) {
      cleanup?.()
      if (session) slots.get('conversation.hero.workspace.mark')({ workspaceSession: session })
    },
    panel(phase, services = [], review) {
      states.push({ workspaceSession: 'A', workspaceId: 'project', phase, services,
        starting: phase === 'starting', paused: phase === 'paused', review })
      if (!review) states.push(true)
      const component = notice({ workspaceSession: 'A', t: ctx.locale.bind() }).children.at(-1)
      const [, line, body] = component.type(component.props).children
      const [summary, retryAll, toggle] = line.children
      return { label: summary.props.title ?? summary.children.at(-1).children[0],
        color: summary.children[0].props.style.background, name: summary.props['aria-label'], retryAll, toggle, body }
    },
    change: value => { generation = value },
    language: value => { active = value },
  }
}

test('the panel and bundled themes use public DSH aliases for host colors', () => {
  assert.doesNotMatch(script, /var\(--dsw-(?!alias-)/)
  assert.doesNotMatch(script, /var\(--dsw-alias-[\w-]+,\s*#/)
  assert.match(script, /var\(--dsw-alias-bg-layer-2,/)
})

test('all existing panels follow the profile theme independently of MCP state', () => {
  const h = setup()
  const ready = { name: 'test', state: 'ready', tools: [] }
  const pending = { ...ready, state: 'pending' }
  const review = { id: 'review', root: '/fixture', items: [
    { name: pending.name, action: 'add', command: 'proof-mcp', executable: '/fixture/proof-mcp', args: [], envNames: [] },
  ] }
  const approval = { phase: 'pending', services: [pending], review }
  const startup = { phase: 'starting', starting: true, services: [
    { ...ready, state: 'starting' }, { name: 'next', state: 'queued', tools: [] },
  ] }
  function render(data, action) {
    const component = h.renderNotice({ phase: 'ready', services: [ready], ...data },
      true, undefined, action && { action }).children.at(-1)
    assert.equal(component.props.key, 'project')
    return component.type(component.props).children
  }
  function decoration(data, action) {
    return render(data, action)[1].children.at(-1)
  }
  assert.ok(!decoration({}))
  assert.ok(!decoration(approval))
  assert.ok(!decoration({ theme: { id: 'constructor' } }))
  for (const { id } of campaigns) {
    const theme = { id, endsAt: Date.now() + 1000 }
    assert.ok(!h.renderNotice({ workspaceId: undefined, theme }).children.at(-1))
    for (const locale of Object.keys(h.messages)) {
      h.language(locale)
      for (const panel of [{}, startup, approval, { ...approval, review: { ...review, deferred: true } },
        { services: [{ ...ready, state: 'disabled' }] }, { phase: 'paused', paused: true, services: [] }]) {
        const view = decoration({ theme, ...panel })
        assert.equal(view.props.locale, locale)
        assert.equal(view.props.theme, theme)
        assert.ok(!decoration(panel))
      }
    }
    for (const action of ['once', 'always', 'later']) {
      assert.equal(decoration({ theme, ...approval }, action).props.theme, theme)
    }
    for (const panel of [startup, { ...startup, services: [ready, startup.services[1]] }, {}]) {
      assert.equal(decoration({ theme, ...panel }, 'always').props.theme, theme)
    }
    for (const phase of ['suspended', 'starting', 'paused']) {
      const empty = { phase, services: [], theme, paused: phase === 'paused' }
      const [, line, body] = render(empty, 'always')
      assert.equal(line.children[0].type, 'span')
      assert.equal(line.children[0].props.className, 'settings')
      assert.equal(line.children.at(-1).props.theme, theme)
      assert.ok(!body)
      assert.equal(decoration(empty).props.theme, theme)
      assert.equal(decoration({ ...empty, inspectionFailed: true }, 'always').props.theme, theme)
    }
    assert.equal(decoration({ theme, ...startup }, 'retry').props.theme, theme)
    assert.equal(decoration({ theme, ...approval }, 'disable').props.theme, theme)
    for (const change of [
      { phase: 'pending' }, { phase: 'degraded' }, { phase: 'blocked' }, { starting: true }, { paused: true },
      { ...approval, review: undefined }, { ...approval, saveFailed: true }, { ...approval, starting: true },
      { ...approval, services: [pending, { name: 'other', state: 'blocked', tools: [] }] },
      { ...startup, services: [...startup.services, { name: 'other', state: 'blocked', tools: [] }] },
      { ...startup, inspectionFailed: true }, { ...startup, services: [] },
      { saveFailed: true }, { inspectionFailed: true }, { modelUnavailable: true }, { services: [] },
      { services: [{ ...ready, disableFailed: true }] }, { services: [{ ...ready, state: 'disabled' }] },
      { services: [{ ...ready, state: 'failed' }] },
    ]) assert.equal(decoration({ theme, ...change }).props.theme, theme)
  }
})

test('the review lists exact arguments, shows all three choices and collapses after deferral', () => {
  const { language, panel, messages } = setup()
  const services = [{ name: 'server', state: 'pending', tools: [] }]
  const review = { id: 'review', root: '/fixture', deferred: false, items: [{
    name: 'server', action: 'replace', command: 'npx', executable: '/fixture/bin/npx',
    args: ['example-mcp', '--label', 'a b'], envNames: ['EXAMPLE_MODE'],
  }] }
  for (const locale of Object.keys(messages)) {
    language(locale)
    const { body, label } = panel('pending', services, review)
    const text = JSON.stringify(body)
    assert.equal(label, messages[locale].pending)
    for (const key of ['later', 'once', 'onceHint', 'always', 'replace', 'dynamic']) assert.ok(text.includes(messages[locale][key]))
    const [, once, always] = body.children.at(-1).children[0]
    for (const [choice, key] of [[once, 'onceHint'], [always, 'remember']]) {
      assert.equal(choice.props.label, messages[locale][key])
      assert.equal(choice.children[0].props['aria-description'], messages[locale][key])
    }
    for (const value of ['example-mcp', 'a b', 'EXAMPLE_MODE', review.root]) assert.ok(text.includes(value))
    assert.ok(!panel('pending', services, { ...review, deferred: true }).body)
  }
})

test('an active letter needs a matching composer but no workspace controls', () => {
  const h = setup()
  const theme = { id: 'new-year-2027', endsAt: Date.now() + 1000 }
  const defaults = { workspaceId: undefined, theme }
  const overlay = { session: 'A' }
  for (const hero of [true, false]) {
    h.frame(hero, overlay)
    if (hero) h.mark('A')
    const [warning, letter, controls] = h.renderNotice(defaults).children
    assert.ok(!warning && !controls)
    assert.equal(letter.props.composer, overlay)
    assert.equal(letter.props.theme, theme)
    assert.ok(!h.renderNotice({ ...defaults, theme: undefined }).children.some(Boolean))
    assert.ok(!h.renderNotice({ ...defaults, theme: { id: 'unknown' } }).children.some(Boolean))
    h.frame(hero, { session: 'B' })
    if (hero) h.mark('A')
    assert.ok(!h.renderNotice(defaults).children.some(Boolean))
  }
})

test('the blank composer hides old controls until its workspace mark matches the session', () => {
  const h = setup()
  h.frame(true)
  assert.equal(h.renderNotice(), null)
  h.mark('A')
  assert.ok(h.renderNotice())
  h.mark(undefined)
  assert.equal(h.renderNotice(), null)
  h.mark('B')
  assert.equal(h.renderNotice(), null)
  h.mark('A')
  assert.ok(h.renderNotice())
  h.mark(undefined)
  h.frame(false)
  assert.ok(h.renderNotice())
  assert.equal(h.renderNotice({ workspaceSession: 'B' }), null)
})

test('all locales surface model and disable failures even when the MCP summary shows fallback', () => {
  const h = setup()
  for (const [locale, messages] of Object.entries(h.messages)) {
    h.language(locale)
    const warning = data => JSON.stringify(h.renderNotice(data).children[0])
    const fallback = { state: 'fallback', tools: [] }
    const mixed = warning({ modelUnavailable: true,
      services: [{ ...fallback, name: 'shared', disableFailed: true }, { ...fallback, name: 'other' }] })
    assert.ok(mixed.includes(messages.modelUnavailable))
    assert.ok(mixed.includes(messages.disableFailed.replace('{names}', 'shared')))
    assert.ok(!mixed.includes('other'))
    assert.ok(warning({ modelUnavailable: true }).includes(messages.modelUnavailable))
    assert.ok(warning({ inspectionFailed: true, paused: true }).includes('cordis.patch.yml'))
    assert.equal(warning({}), 'false')
  }
})

test('the summary tooltip matches disabled-only MCP in every language without disabling workspace settings', () => {
  const { language, messages, panel } = setup()
  const disabled = { name: 'shared', state: 'disabled', tools: [] }
  const connected = { name: 'extra', state: 'ready', tools: ['ping'] }
  for (const [locale, t] of Object.entries(messages)) {
    language(locale)
    const off = panel('ready', [disabled])
    assert.equal(off.label, t.disabled, locale)
    assert.equal(off.name, t.group + ' ' + t.disabled, locale)
    assert.equal(off.toggle.children[0], t.disable, locale)
    assert.equal(panel('ready').label, t.enabled, locale)
    const mixed = panel('ready', [disabled, connected])
    assert.equal(mixed.label, t.enabled, locale)
    assert.equal(mixed.name, t.group + ' 1/1', locale)
    assert.notEqual(off.color, mixed.color, locale)
  }
})

test('the panel distinguishes blocked and suspended settings and permits a pause during startup', () => {
  const { panel } = setup()
  const ready = panel('ready')
  assert.equal(ready.label, 'Active')
  for (const [phase, label] of [['blocked', 'Blocked'], ['suspended', 'Suspended'],
    ['degraded', 'Partial'], ['starting', 'Starting'], ['paused', 'Paused']]) {
    const view = panel(phase)
    assert.equal(view.label, label)
    assert.notEqual(view.color, ready.color)
  }
  const starting = panel('starting', [{ name: 'slow', state: 'starting', tools: [] }])
  assert.equal(starting.toggle.children[0], 'Disable')
  assert.equal(starting.toggle.props.disabled, false)
  assert.equal(panel('paused').toggle.children[0], 'Enable')
  const blocked = panel('blocked', [{ name: 'only', state: 'blocked', tools: [] }])
  assert.equal(blocked.label, 'Blocked')
  assert.notEqual(blocked.color, ready.color)
})

test('fallback to Host settings is distinct from a blocked service in every language', async () => {
  const { language, messages, panel, set, candidates } = setup()
  const fallback = { name: 'shared', state: 'fallback', tools: [] }
  for (const [locale, t] of Object.entries(messages)) {
    language(locale)
    const view = panel('degraded', [fallback])
    assert.ok(t.fallback && t.fallbackHint && t.fallback !== t.blocked, locale)
    assert.equal(view.label, t.fallback, locale)
    const row = view.body.children[0][0].children[0]
    assert.equal(row.props.title, t.fallbackHint, locale)
    assert.ok(JSON.stringify(row.children).includes(t.fallback), locale)
    assert.ok(!view.retryAll)
  }
  set('A', [fallback])
  assert.equal((await candidates('A')).length, 0)
})

test('workspace mentions drill into one server and recheck its exact tool before sending', async () => {
  const { source, candidates, signal, set } = setup()
  set('A', [
    { name: 'shared', state: 'ready', tools: ['ping'] },
    { name: 'broken', state: 'timeout', tools: [] },
  ])
  set('B', [{ name: 'shared', state: 'disabled', tools: [] }])
  assert.equal(source.trigger, '@')
  assert.equal((await candidates('B')).length, 0)
  const [candidate, extra] = await candidates('A')
  assert.equal(candidate.name, 'shared')
  assert.equal(extra, undefined)
  const session = { sessionId: 'A' }
  assert.equal(source.onPick({ session, candidate, action: 'drill' }).text, '@shared/')
  const server = source.onPick({ session, candidate }).insert
  assert.match(await source.codec.serialize(server.ref, signal), /mcp__shared__\*/)
  const [tool] = await candidates('A', 'shared/')
  assert.equal(tool.name, 'shared/ping')
  const { insert } = source.onPick({ session, candidate: tool })
  assert.equal(source.codec.clipboardText(insert.ref), '@mcp:shared/ping')
  assert.match(await source.codec.serialize(insert.ref, signal), /mcp__shared__ping/)
  set('A', [{ name: 'shared', state: 'ready', tools: [] }])
  await assert.rejects(source.codec.serialize(insert.ref, signal), /unavailable/)
})

test('a malformed workspace mention cannot turn into a server or tool reference', async () => {
  const { source, signal, set } = setup()
  set('A', [{ name: 'shared', state: 'ready', tools: ['ping'] }])
  for (const ref of ['invalid', '{}', 'null', '["A",null]', '["A","shared/"]',
    '["A","shared//ping"]', '["A","shared/ping/extra"]', '["A","shared","extra"]']) {
    await assert.rejects(source.codec.serialize(ref, signal), /MCP reference unavailable/)
  }
})

test('closing a session discards in-flight mentions even when its Web binding survives', async () => {
  const { candidates, set, close } = setup()
  set('A', [{ name: 'shared', state: 'ready', tools: ['ping'] }])
  const pending = candidates('A')
  close('A')
  assert.equal((await pending).length, 0)
})

test('a lost or replaced Web connection discards stale workspace candidates', async () => {
  const { candidates, change, set } = setup()
  set('A', [{ name: 'one', state: 'ready', tools: ['ping'] }])
  const pending = candidates('A')
  change(undefined)
  assert.equal((await pending).length, 0)
  assert.equal((await candidates('A')).length, 0)
  change({})
  set('A', [{ name: 'two', state: 'ready', tools: ['ping'] }])
  assert.equal((await candidates('A'))[0].name, 'two')
})

test('retry all has a short localized label and explains its scope on hover', () => {
  const { language, panel, messages } = setup()
  const labels = {
    en: 'Retry all', zh: '重试全部', ja: 'すべて再試行', es: 'Reintentar todo',
    fr: 'Tout réessayer', de: 'Alle wiederholen', ru: 'Повторить всё', pt: 'Repetir tudo',
  }
  const failed = { name: 'search', state: 'failed', tools: [] }
  const timeout = { name: 'shared', state: 'timeout', ms: 2500, tools: [] }
  assert.deepEqual(Object.keys(messages).sort(), Object.keys(labels).sort())
  for (const [id, label] of Object.entries(labels)) {
    language(id)
    assert.ok(!panel('degraded', [failed]).retryAll)
    const { name, retryAll } = panel('degraded', [failed, timeout])
    assert.equal(name, messages[id].group + ' 0/2')
    assert.equal(retryAll.children[0], label)
    assert.equal(retryAll.props['aria-label'], label)
    assert.equal(retryAll.props.title, messages[id].scope)
    assert.equal(retryAll.props['aria-description'], messages[id].scope)
  }
})

test('workspace controls and mention counts follow the active Web language', async () => {
  const { candidates, set, messages, language } = setup()
  const expected = {
    en: ['Enable', 'Disable', '1 tool', '2 tools'],
    zh: ['启用', '停用', '1 个工具', '2 个工具'],
    ja: ['有効化', '無効化', 'ツール 1 件', 'ツール 2 件'],
    es: ['Activar', 'Desactivar', '1 herramienta', '2 herramientas'],
    fr: ['Activer', 'Désactiver', '1 outil', '2 outils'],
    de: ['Aktivieren', 'Deaktivieren', '1 Tool', '2 Tools'],
    ru: ['Включить', 'Отключить', '1 инструмент', '2 инструмента'],
    pt: ['Ativar', 'Desativar', '1 ferramenta', '2 ferramentas'],
  }
  set('A', [
    { name: 'one', state: 'ready', tools: ['ping'] },
    { name: 'two', state: 'ready', tools: ['ping', 'disconnect'] },
  ])
  for (const [id, labels] of Object.entries(expected)) {
    language(id)
    const dict = messages[id]
    for (const key of Object.keys(messages.zh)) assert.ok(dict[key]?.trim(), id + '.' + key)
    const [one, two] = await candidates('A')
    assert.equal(one.section, dict.group)
    assert.deepEqual([dict.enable, dict.disable, one.description, two.description], labels)
  }
  language('ru')
  set('A', [{ name: 'many', state: 'ready', tools: ['a', 'b', 'c', 'd', 'e'] }])
  assert.equal((await candidates('A'))[0].description, '5 инструментов')
})
