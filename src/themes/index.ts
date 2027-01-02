import { lstatSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Campaign {
  id: string
  startsAt: string
  endsAt: string
  priority: number
}

// One entry owns the schedule and the matching client directory.
export const campaigns: readonly Campaign[] = [{
  id: 'new-year-2027',
  startsAt: '2027-01-25T00:00:00+08:00',
  endsAt: '2027-03-01T00:00:00+08:00',
  priority: 10,
}]

function timestamp(value: string) {
  const match = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value)
  const time = Date.parse(value)
  // Date.parse alone normalizes dates such as February 30.
  return match && Number.isFinite(time) && new Date(match[1]!).toISOString().startsWith(match[1]!) ? time : NaN
}

export function schedule(entries: readonly Campaign[]) {
  return entries.flatMap(({ id, startsAt, endsAt, priority }) => {
    const start = timestamp(startsAt)
    const end = timestamp(endsAt)
    if (!/^[a-z][a-z0-9-]*$/.test(id) || !(start < end) || !Number.isFinite(priority) ||
        entries.filter(item => item.id === id).length !== 1) return []
    return [{ id, start, end, priority }]
  }).sort((a, b) => b.priority - a.priority || b.start - a.start || (a.id < b.id ? -1 : 1))
}

export interface PanelTheme {
  id: string
  endsAt: number
}

// Keep the original public command and its accepted spelling alias.
export function parseThemeCommand(input: string) {
  const match = /^them\s+(enable|disable|disabel)$/.exec(input)
  return match ? match[1] === 'enable' : undefined
}

export class ThemeSchedule {
  private readonly entries
  private readonly disabled = new Set<string>()
  private timer?: NodeJS.Timeout
  private previous?: string

  constructor(private readonly profile: string, private readonly changed: () => void,
    entries: readonly Campaign[] = campaigns) {
    this.entries = schedule(entries)
    for (const { id } of this.entries) {
      try {
        if (lstatSync(this.marker(id), { throwIfNoEntry: false })) this.disabled.add(id)
      } catch {
        // An inaccessible preference must never prevent workspace activation.
        this.disabled.add(id)
      }
    }
    this.previous = this.current()?.id
    this.arm()
  }

  private marker(id: string) {
    if (realpathSync(this.profile) !== this.profile) throw new Error('Invalid theme profile')
    return join(this.profile, 'workspace-theme-' + id + '.disabled')
  }

  current(now = Date.now()) {
    const active = this.entries.find(item => item.start <= now && now < item.end)
    if (active) return { id: active.id, endsAt: active.end, enabled: !this.disabled.has(active.id) }
  }

  panel(): PanelTheme | undefined {
    const active = this.current()
    if (active?.enabled) return { id: active.id, endsAt: active.endsAt }
  }

  action() {
    const active = this.current()
    if (active) return active.enabled ? 'them disable' : 'them enable'
  }

  setEnabled(enabled: boolean) {
    const active = this.current()
    if (!active) return false
    if (active.enabled === enabled) return true
    const file = this.marker(active.id)
    if (enabled) {
      const stat = lstatSync(file, { throwIfNoEntry: false })
      if (stat) {
        if (!stat.isFile() || stat.size || stat.nlink !== 1) throw new Error('Invalid theme preference')
        unlinkSync(file)
      }
      this.disabled.delete(active.id)
    } else {
      writeFileSync(file, '', { flag: 'wx', mode: 0o600 })
      this.disabled.add(active.id)
    }
    this.changed()
    return true
  }

  private arm() {
    const now = Date.now()
    const id = this.current(now)?.id
    const next = Math.min(...this.entries.flatMap(item => [item.start, item.end]).filter(time => time > now))
    if (Number.isFinite(next)) {
      // Recheck wall time after clock corrections without polling the client.
      this.timer = setTimeout(() => this.arm(), Math.min(next - now, 60_000)).unref()
    }
    if (this.previous !== id) {
      this.previous = id
      this.changed()
    }
  }

  dispose() {
    clearTimeout(this.timer)
  }
}
