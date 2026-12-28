import { createHash, randomUUID } from 'node:crypto'
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readSync, realpathSync,
  renameSync, writeFileSync, type Stats } from 'node:fs'
import { join, relative, sep } from 'node:path'

export interface WorkspaceOwner {
  id: string
  environment: string
  root: string
}

export function fingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

function outside(root: string, path: string) {
  return relative(root, path).startsWith('..' + sep)
}

function privateEntry(stat: Stats) {
  return stat.uid === process.getuid?.() && !(stat.mode & 0o077)
}

// One bounded, private record per workspace. Never persist a command, path, argument or review code.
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
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 64 || !privateEntry(stat)) {
      throw new Error('Unsafe trust record')
    }
    const fd = openSync(this.file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const opened = fstatSync(fd)
      if (opened.ino !== stat.ino || opened.dev !== stat.dev || opened.size !== stat.size) {
        throw new Error('Trust record changed')
      }
      const bytes = Buffer.alloc(65)
      if (readSync(fd, bytes) !== stat.size) throw new Error('Trust record changed')
      const value = bytes.toString('utf8', 0, stat.size)
      if (!/^(?:[a-f0-9]{64}|revoked)$/.test(value)) throw new Error('Invalid trust record')
      return value
    } finally {
      closeSync(fd)
    }
  }

  write(value: string) {
    if (!/^(?:[a-f0-9]{64}|revoked)$/.test(value)) throw new Error('Invalid trust decision')
    this.checkDirectory(true)
    this.read()
    const staging = join(this.directory, randomUUID() + '.tmp')
    writeFileSync(staging, value, { flag: 'wx', mode: 0o600 })
    renameSync(staging, this.file)
  }
}

export interface Review {
  store: TrustStore
  key: string
  explicit: boolean
  signal: AbortSignal
  confirm(): Promise<boolean>
  current(): Promise<boolean>
}

// The terminal can show only one plan at a time. Re-read the decision after waiting so
// sibling Agents reuse an approval without sharing the approving Agent's lifetime.
export class WorkspaceTrust {
  private queue = Promise.resolve()
  private readonly denied = new Set<string>()

  async authorize(review: Review): Promise<boolean> {
    const { key, store, signal, explicit } = review
    const existing = store.read()
    if (signal.aborted) return false
    if (existing === key) return true
    const task = this.queue.then(async () => {
      if (signal.aborted) return false
      const saved = store.read()
      if (saved === key) return true
      if (!explicit && (saved === 'revoked' || this.denied.has(key))) return false
      if (!await review.current() || signal.aborted) return false
      if (!await review.confirm()) {
        if (!signal.aborted) this.denied.add(key)
        return false
      }
      if (signal.aborted || !await review.current()) return false
      if (signal.aborted || store.read() !== saved) return false
      store.write(key)
      this.denied.delete(key)
      return true
    })
    this.queue = task.then(() => {}, () => {})
    return task
  }
}
