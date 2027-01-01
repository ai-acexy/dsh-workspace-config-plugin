import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import test from 'node:test'
import { ThemeSchedule, campaigns, schedule } from '../dist/them/index.js'
import { clientThemes } from '../src/them/lifecycle.mjs'
import { createScenes } from '../src/them/new-year-2027/parade.mjs'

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
