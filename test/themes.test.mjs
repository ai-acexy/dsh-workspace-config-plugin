import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { ThemeSchedule, campaigns, parseThemeCommand, schedule } from '../dist/themes/index.js'
import { clientThemes } from '../src/themes/lifecycle.mjs'
import { decorateInput } from '../src/themes/new-year-2027/letter.mjs'
import { createScenes } from '../src/themes/new-year-2027/parade.mjs'
import { createWishPicker } from '../src/themes/new-year-2027/greetings.mjs'
import { renderer } from '../src/themes/build.mjs'

test('theme command keeps the public spelling and the original disable alias', () => {
  assert.equal(parseThemeCommand('them enable'), true)
  assert.equal(parseThemeCommand('them disable'), false)
  assert.equal(parseThemeCommand('them disabel'), false)
  for (const input of ['them', 'theme enable', 'them enabled', 'them disable more']) {
    assert.equal(parseThemeCommand(input), undefined)
  }
})

test('the spring letter ignores a different session, missing editor or unavailable input store', () => {
  const card = { getAttribute: () => 'a', querySelector: () => null }
  const host = { closest: () => card }
  const state = () => assert.fail('Do not access an unrelated composer')
  assert.equal(decorateInput({ host, session: 'b', state }), undefined)
  assert.equal(decorateInput({ host, session: 'a', state }), undefined)
  card.querySelector = () => ({})
  assert.equal(decorateInput({ host, session: 'a', state: () => undefined }), undefined)
})

test('the spring letter tracks the native input without editing it and releases all effects', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const reduced = new EventTarget()
  const doc = new EventTarget()
  const attrs = new Set()
  const card = { clientWidth: 712, getAttribute: () => 'a', querySelector: () => ({}) }
  const host = {
    ownerDocument: doc, closest: () => card,
    setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name),
    toggleAttribute: (name, on) => on ? attrs.add(name) : attrs.delete(name),
  }
  let notify, resize
  doc.defaultView = { ResizeObserver: class {
    constructor(callback) { resize = callback }
    observe(target) { assert.equal(target, card) }
    disconnect() { resize = undefined }
  } }
  let snapshot = { phase: 'plain', draft: '', attachmentIds: [] }
  const state = {
    getSnapshot: () => snapshot,
    subscribe(callback) { notify = callback; return () => { notify = undefined } },
  }
  const change = patch => { snapshot = Object.freeze({ ...snapshot, ...patch }); notify() }
  const dispose = decorateInput({ host, session: 'a', state: () => state }, reduced)
  assert.deepEqual(attrs, new Set(['data-spring-letter', 'data-spring-pattern']))
  card.clientWidth = 370
  resize()
  assert.ok(!attrs.has('data-spring-pattern'))
  card.clientWidth = 371
  resize()
  assert.ok(attrs.has('data-spring-pattern'))
  change({ attachmentIds: ['example'] })
  assert.ok(!attrs.has('data-spring-pattern'))
  change({ attachmentIds: [], draft: 'hello' })
  assert.ok(!attrs.has('data-spring-pattern'))
  change({ phase: 'submitting' })
  assert.ok(!attrs.has('data-spring-delivery'))
  change({ phase: 'sending' })
  t.mock.timers.tick(400)
  notify()
  assert.ok(attrs.has('data-spring-delivery'))
  t.mock.timers.tick(160)
  assert.ok(!attrs.has('data-spring-delivery'))
  change({ phase: 'plain' })
  change({ phase: 'sending' })
  reduced.matches = true
  reduced.dispatchEvent(new Event('change'))
  assert.ok(!attrs.has('data-spring-delivery'))
  change({ phase: 'plain' })
  change({ phase: 'sending' })
  assert.ok(!attrs.has('data-spring-delivery'))
  reduced.matches = false
  change({ phase: 'plain' })
  change({ phase: 'sending' })
  assert.ok(attrs.has('data-spring-delivery'))
  dispose()
  assert.equal(attrs.size, 0)
  assert.equal(notify, undefined)
  assert.equal(resize, undefined)
  assert.equal(snapshot.draft, 'hello')
})

test('the offline reviewer receives a standalone renderer for registered campaigns only', async () => {
  for (const { id } of campaigns) {
    const mount = runInNewContext(await renderer(id), {}, { timeout: 2000 })
    assert.equal(typeof mount, 'function')
  }
  await assert.rejects(renderer('../unregistered'), /Unknown theme/)
})

test('greeting channels shuffle separately and avoid repeating across deck boundaries', () => {
  const next = createWishPicker()
  const choices = ['A', 'B', 'C']
  let previous
  for (let round = 0; round < 4; round++) {
    const batch = choices.map(() => {
      next('sky', ['X', 'Y'])
      return next('line', choices)
    })
    assert.notEqual(batch[0], previous)
    assert.deepEqual(batch.toSorted(), choices)
    previous = batch.at(-1)
  }
  assert.equal(next('line', ['A']), 'A')
})

const first = { id: 'winter', priority: 1, startsAt: '2027-01-01T00:00:00+08:00', endsAt: '2027-01-02T00:00:00+08:00' }
const start = Date.parse('2026-12-31T16:00:00Z')
const end = start + 86400000
function profile() {
  mkdirSync('.cache', { recursive: true })
  return mkdtempSync(process.cwd() + '/.cache/theme-test-')
}

test('the 2027 theme spans January 25 through the last millisecond of February in China', t => {
  const from = Date.parse('2027-01-24T16:00:00Z')
  const until = Date.parse('2027-02-28T16:00:00Z')
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: from - 1 })
  const changes = []
  const themes = new ThemeSchedule(profile(), () => changes.push(themes.action()))
  assert.equal(themes.panel(), undefined)
  t.mock.timers.tick(1)
  assert.deepEqual(themes.panel(), { id: 'new-year-2027', endsAt: until })
  t.mock.timers.tick(until - from - 1)
  assert.equal(themes.panel()?.id, 'new-year-2027')
  t.mock.timers.tick(1)
  assert.equal(themes.panel(), undefined)
  assert.deepEqual(changes, ['them disable', undefined])
  themes.dispose()
})

test('the long campaign re-arms the browser timeout and restores the panel exactly at expiry', t => {
  const campaign = campaigns.find(entry => entry.id === 'new-year-2027')
  const from = Date.parse(campaign.startsAt)
  const until = Date.parse(campaign.endsAt)
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: from })
  let disposed = 0
  const doc = Object.assign(new EventTarget(), { defaultView: new EventTarget() })
  const registry = clientThemes({ 'new-year-2027': () => ({ dispose() { disposed++ } }) })
  registry.mount({ ownerDocument: doc }, { id: 'new-year-2027', endsAt: until })
  t.mock.timers.tick(2_147_483_647)
  t.mock.timers.tick(until - from - 2_147_483_647 - 1)
  assert.equal(disposed, 0)
  t.mock.timers.tick(1)
  assert.equal(disposed, 1)
})

test('waking or refocusing after a clock change clears an expired theme before its timer runs', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start })
  for (const event of ['visibilitychange', 'focus']) {
    t.mock.timers.setTime(start)
    const doc = Object.assign(new EventTarget(), { defaultView: new EventTarget() })
    const target = event === 'focus' ? doc.defaultView : doc
    let disposals = 0
    const registry = clientThemes({ winter: () => ({ dispose() { disposals++ } }) })
    const release = registry.mount({ ownerDocument: doc }, { id: 'winter', endsAt: end })
    t.mock.timers.setTime(end - 1)
    target.dispatchEvent(new Event(event))
    assert.equal(disposals, 0)
    t.mock.timers.setTime(end)
    target.dispatchEvent(new Event(event))
    assert.equal(disposals, 1)
    release()
    t.mock.timers.tick(1)
    assert.equal(disposals, 1)
  }
})

test('the five parade scenes use local artwork and only wide rows have idle scenery', () => {
  const scenes = createScenes()
  assert.equal(scenes.render(359), '')
  assert.match(scenes.render(360), /#cloud/)
  assert.equal(new Set(scenes.blessings).size, 12)
  for (const kind of ['crackers', 'supper', 'wish', 'sky', 'packets']) {
    for (const width of [110, 179, 360, 491]) {
      for (const ms of [0, 2250, scenes.duration[kind] - 1]) {
        const art = scenes.render(width, kind, ms, scenes.blessings[0])
        assert.doesNotMatch(art, /NaN|undefined|Infinity|href="[^#]/)
        if (kind === 'wish' && ms === 2250) {
          assert.equal([...art.matchAll(/<text [^>]+>(.)<\/text>/g)].map(match => match[1]).join(''), scenes.blessings[0])
        }
      }
    }
  }
})

test('local expiry and the Host update release one view exactly once in either order', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start })
  const doc = Object.assign(new EventTarget(), { defaultView: new EventTarget() })
  let mounts = 0, disposals = 0, clears = 0
  const host = { ownerDocument: doc, shadowRoot: { replaceChildren: () => clears++ } }
  const registry = clientThemes({
    winter() {
      mounts++
      return { dispose() { disposals++ } }
    },
    broken() { throw Error('Synthetic render failure') },
  })
  assert.equal(registry.has('constructor'), false)
  assert.equal(registry.mount(host, { id: 'winter', endsAt: start }), undefined)
  const cleanup = registry.mount(host, { id: 'winter', endsAt: start + 200 })
  t.mock.timers.tick(200)
  assert.equal(disposals, 1)
  cleanup()
  const replacement = registry.mount(host, { id: 'winter', endsAt: start + 400 })
  replacement()
  doc.dispatchEvent(new Event('visibilitychange'))
  doc.defaultView.dispatchEvent(new Event('focus'))
  t.mock.timers.tick(200)
  assert.deepEqual([mounts, disposals, clears], [2, 2, 2])
  registry.mount(host, { id: 'broken', endsAt: end })()
  assert.equal(clears, 3)
})

test('a theme needs a unique ID and a valid, explicit, nonempty time range', () => {
  assert.equal(schedule(campaigns).length, campaigns.length)
  for (const invalid of [
    { id: '../test' }, { startsAt: undefined }, { endsAt: undefined },
    { startsAt: '2026-12-31T16:00:00' }, { startsAt: '2026-02-30T00:00:00Z' },
    { startsAt: first.endsAt }, { endsAt: '2026-12-31T15:59:59Z' }, { priority: NaN },
  ]) assert.deepEqual(schedule([{ ...first, ...invalid }]), [])
  assert.deepEqual(schedule([first, first]), [])
  assert.deepEqual(schedule([first]), [{ id: 'winter', start, end, priority: 1 }])
})

test('a running profile changes at both boundaries and cancels the next change on unload', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start - 1 })
  const changes = []
  const next = { ...first, id: 'spring', startsAt: first.endsAt, endsAt: '2027-01-03T00:00:00+08:00' }
  const themes = new ThemeSchedule(profile(), () => changes.push(themes.action()), [first, next])
  assert.equal(themes.panel(), undefined)
  assert.equal(themes.action(), undefined)
  assert.equal(themes.setEnabled(true), false)
  t.mock.timers.tick(1)
  assert.deepEqual(themes.panel(), { id: first.id, endsAt: end })
  t.mock.timers.tick(end - start - 1)
  assert.equal(themes.panel().id, first.id)
  t.mock.timers.tick(1)
  assert.equal(themes.panel().id, next.id)
  assert.deepEqual(changes, ['them disable', 'them disable'])
  themes.dispose()
  t.mock.timers.tick(end - start)
  assert.equal(changes.length, 2)
  assert.equal(themes.action(), undefined)
  assert.equal(themes.setEnabled(false), false)
})

test('overlap resolution is deterministic and opting out does not reveal another theme', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start + 3600000 })
  const later = { ...first, id: 'later', startsAt: '2026-12-31T17:00:00Z' }
  const high = { ...first, id: 'high', priority: 2, endsAt: '2026-12-31T17:00:01Z' }
  const entries = [first, later, high, { ...later, id: 'earlier-id' }]
  const dir = profile()
  const changes = []
  const open = () => new ThemeSchedule(dir, () => changes.push(Date.now()), entries)
  const original = open()
  assert.equal(original.panel().id, high.id)
  assert.equal(original.setEnabled(false), true)
  assert.equal(original.setEnabled(false), true)
  assert.equal(original.panel(), undefined)
  assert.equal(original.action(), 'them enable')
  original.dispose()
  const restarted = open()
  assert.equal(restarted.panel(), undefined)
  const other = new ThemeSchedule(profile(), () => {}, entries)
  assert.equal(other.panel().id, high.id)
  other.dispose()
  assert.equal(restarted.setEnabled(true), true)
  assert.equal(restarted.panel().id, high.id)
  t.mock.timers.tick(1000)
  assert.equal(restarted.panel().id, 'earlier-id')
  t.mock.timers.tick(end - Date.now())
  assert.equal(restarted.panel(), undefined)
  assert.equal(restarted.action(), undefined)
  assert.equal(changes.length, 4)
  restarted.dispose()
})
