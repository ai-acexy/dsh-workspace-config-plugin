import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readSync, realpathSync,
  renameSync, unlinkSync, writeFileSync, type Stats } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Action } from './config.js'
import type { LaunchPlan } from './review.js'

export interface WorkspaceOwner {
  id: string
  environment: string
  root: string
}

export function fingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

// Keep this namespace distinct from historical digests and plain enabled flags.
const approval = /^mcp1:[a-f0-9]{64}$/

export function approvalKey(owner: WorkspaceOwner, profile: string, actions: ReadonlyMap<string, Action>,
  launches: LaunchPlan[]): string {
  // Ignore formatting, model edits, unrelated inherited services and mapping order.
  const plan = launches.map(launch => ({
    ...launch, env: Object.entries(launch.env ?? {}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0),
    action: actions.get(launch.name),
  })).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  const disabled = [...actions].filter(([, action]) => action === 'disable').map(([name]) => name).sort()
  return 'mcp1:' + fingerprint({ owner, profile, plan, disabled })
}

function outside(root: string, path: string) {
  return relative(root, path).startsWith('..' + sep)
}

function privateEntry(stat: Stats) {
  return stat.uid === process.getuid?.() && !(stat.mode & 0o077)
}

// A single private record per workspace. Legacy records never grant MCP access.
export class TrustStore {
  private readonly directory: string
  private readonly file: string

  constructor(private readonly profile: string, private readonly owner: WorkspaceOwner) {
    this.directory = join(profile, 'workspace-config')
    this.file = join(this.directory, fingerprint(owner.id) + '.trust')
  }

  private checkDirectory(create: boolean): boolean {
    if (realpathSync(this.profile) !== this.profile || !outside(this.owner.root, this.profile) ||
        !outside(this.profile, this.owner.root)) throw new Error('Unsafe Host profile')
    if (create && !lstatSync(this.directory, { throwIfNoEntry: false })) {
      mkdirSync(this.directory, { mode: 0o700 })
    }
    const stat = lstatSync(this.directory, { throwIfNoEntry: false })
    if (!stat) return false
    if (!stat.isDirectory() || !privateEntry(stat)) throw new Error('Unsafe trust directory')
    return true
  }

  read(): string | undefined {
    if (!this.checkDirectory(false)) return
    const stat = lstatSync(this.file, { throwIfNoEntry: false })
    if (!stat) return
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 69 || !privateEntry(stat)) {
      throw new Error('Unsafe trust record')
    }
    const fd = openSync(this.file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const opened = fstatSync(fd)
      if (opened.ino !== stat.ino || opened.dev !== stat.dev || opened.size !== stat.size) {
        throw new Error('Trust record changed')
      }
      const bytes = Buffer.alloc(70)
      if (readSync(fd, bytes) !== stat.size) throw new Error('Trust record changed')
      const value = bytes.toString('utf8', 0, stat.size)
      if (!approval.test(value) && !/^(?:[a-f0-9]{64}|revoked|enabled)$/.test(value)) throw new Error('Invalid trust record')
      return value
    } finally {
      closeSync(fd)
    }
  }

  write(value: string) {
    if (value !== 'enabled' && value !== 'revoked' && !approval.test(value)) throw new Error('Invalid workspace state')
    this.checkDirectory(true)
    this.read()
    const staging = join(this.directory, randomUUID() + '.tmp')
    const fd = openSync(staging, 'wx', 0o600)
    try {
      try {
        writeFileSync(fd, value)
      } finally {
        closeSync(fd)
      }
      renameSync(staging, this.file)
    } catch (error) {
      unlinkSync(staging)
      throw error
    }
  }
}
