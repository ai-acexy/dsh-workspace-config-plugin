import { constants, lstatSync, realpathSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { lstat, open, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { isAlias, isMap, isNode, isScalar, parseDocument, visit } from 'yaml'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'

export interface WorkspacePatch {
  model?: ModelSelection
  servers: ProjectServer[]
}

export interface ServerTimeouts {
  startupTimeoutMs: number
  toolCallTimeoutMs: number
  closeTimeoutMs: number
}

export interface ProjectServer {
  name: string
  enabled: boolean
  command: string
  args: string[]
  timeouts: ServerTimeouts
}

export type Action = 'inherit' | 'add' | 'replace' | 'disable' | 'inactive'

export function planServers(servers: ProjectServer[], inherited: ReadonlySet<string>): Map<string, Action> {
  const plan = new Map<string, Action>()
  for (const name of inherited) plan.set(name, 'inherit')
  for (const { name, enabled } of servers) {
    const present = inherited.has(name)
    plan.set(name, enabled ? (present ? 'replace' : 'add') : (present ? 'disable' : 'inactive'))
  }
  return plan
}

const maxPatchBytes = 64 * 1024
const maxYamlDepth = 12
const maxServers = 64
const forbidden = new Set(['__proto__', 'constructor', 'prototype', '<<'])

function requireValid(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid workspace patch')
}

function mapping(value: unknown, fields?: string[]): Record<string, unknown> {
  requireValid(value !== null && typeof value === 'object' && !Array.isArray(value))
  if (fields) requireValid(Object.keys(value).every(key => fields.includes(key)))
  return value as Record<string, unknown>
}

function timeout(value: unknown, limit: number): number {
  requireValid(typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= limit)
  return value
}

function identifier(value: unknown): string {
  requireValid(typeof value === 'string' && value.length > 0 && value === value.trim() &&
    !/[\x00-\x1f\x7f-\x9f]|\$\{|\{\{/.test(value))
  return value
}

function parseModel(input: unknown): ModelSelection {
  const { provider, model, reasoningEffort } = mapping(input, ['provider', 'model', 'reasoningEffort'])
  const selection: ModelSelection = { provider: identifier(provider), model: identifier(model) }
  // The provider validates its own effort identifiers after workspace approval.
  if (reasoningEffort !== undefined) {
    selection.reasoningEffort = identifier(reasoningEffort) as ModelSelection['reasoningEffort']
  }
  return selection
}

export function parsePatch(source: string): WorkspacePatch {
  requireValid(Buffer.byteLength(source) <= maxPatchBytes)
  const doc = parseDocument(source, { schema: 'core', strict: true, prettyErrors: false })
  requireValid(!doc.errors.length && !doc.warnings.length)
  visit(doc, (_, node, path) => {
    requireValid(path.length <= maxYamlDepth && !isAlias(node))
    if (isNode(node)) requireValid(!node.tag && !('anchor' in node && node.anchor))
    if (isMap(node)) {
      for (const { key } of node.items) {
        requireValid(isScalar(key) && typeof key.value === 'string' && !forbidden.has(key.value))
      }
    }
  })
  const rows: unknown = doc.toJS({ maxAliasCount: 0 })
  requireValid(Array.isArray(rows) && rows.length <= 2)
  const patch: WorkspacePatch = { servers: [] }
  const seen = new Set<string>()
  for (const input of rows) {
    const { id, config } = mapping(input, ['id', 'config'])
    requireValid(typeof id === 'string' && !seen.has(id))
    seen.add(id)
    if (id === 'agent-default-model') patch.model = parseModel(config)
    else if (id === 'mcp-manager') patch.servers = parseServers(config)
    else throw new Error('Unsupported workspace row')
  }
  return patch
}

function parseServers(input: unknown): ProjectServer[] {
  const config = mapping(input, ['servers'])
  if (config.servers === undefined) return []
  const entries = Object.entries(mapping(config.servers))
  requireValid(entries.length <= maxServers)
  return entries.map(([name, input]) => {
    requireValid(/^[A-Za-z0-9_-]{1,32}$/.test(name))
    const {
      transport, command, enabled = true, args = [], env = {}, cwd = '', headers = {}, url = '',
      reconnect, toolLoading = 'eager', startupTimeoutMs = 10000, toolCallTimeoutMs = 60000, closeTimeoutMs = 5000,
    } = mapping(input, [
      'transport', 'command', 'enabled', 'args', 'env', 'cwd', 'headers', 'url', 'reconnect', 'toolLoading',
      'startupTimeoutMs', 'toolCallTimeoutMs', 'closeTimeoutMs',
    ])
    requireValid(transport === 'stdio' && typeof enabled === 'boolean')
    // Explicit neutral values from a Host export cannot change the launch policy.
    mapping(env, [])
    mapping(headers, [])
    requireValid(url === '' && (cwd === '' || cwd === '.') && toolLoading === 'eager')
    requireValid(reconnect === undefined || mapping(reconnect, ['enabled']).enabled === false)
    requireValid(typeof command === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(command))
    requireValid(Array.isArray(args) && args.every(arg => typeof arg === 'string' && !/[\0\r\n]|\$\{|\{\{/.test(arg)))
    const timeouts = {
      startupTimeoutMs: timeout(startupTimeoutMs, 30000),
      toolCallTimeoutMs: timeout(toolCallTimeoutMs, 60000),
      closeTimeoutMs: timeout(closeTimeoutMs, 5000),
    }
    return { name, enabled, command, args, timeouts }
  })
}

export interface PatchSnapshot extends WorkspacePatch {
  revision: string
  unchanged(): boolean
}

const missingPatch = (): PatchSnapshot => ({ servers: [], revision: 'missing', unchanged: () => false })

export async function readSnapshot(root: string): Promise<PatchSnapshot> {
  const directory = join(root, '.dsh')
  const file = join(directory, 'cordis.patch.yml')
  const dir = await lstat(directory).catch(missing)
  if (!dir) return missingPatch()
  requireValid(dir.isDirectory() && await realpath(directory) === directory)
  const before = await lstat(file).catch(missing)
  if (!before) return missingPatch()
  requireValid(before.isFile() && before.size <= maxPatchBytes && before.nlink === 1)
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const opened = await handle.stat()
    requireValid(opened.isFile() && opened.dev === before.dev && opened.ino === before.ino)
    // Bound reads even if the file grows after the initial stat.
    const bytes = Buffer.alloc(maxPatchBytes + 1)
    let length = 0
    while (length <= maxPatchBytes) {
      const { bytesRead } = await handle.read(bytes, length, bytes.length - length)
      if (!bytesRead) break
      length += bytesRead
    }
    const after = await lstat(file)
    requireValid(length === before.size && after.ino === before.ino && after.dev === before.dev &&
      after.ctimeMs === before.ctimeMs && await realpath(file) === file)
    const content = bytes.subarray(0, length)
    const digest = createHash('sha256').update(content).digest('hex')
    return {
      ...parsePatch(new TextDecoder('utf-8', { fatal: true }).decode(content)),
      revision: [dir.dev, dir.ino, before.dev, before.ino, before.ctimeMs, digest].join(':'),
      // Guards run synchronously. Check identity here and rehash before every launch.
      unchanged() {
        try {
          if (realpathSync(root) !== root) return false
          const parent = lstatSync(directory)
          if (!parent.isDirectory() || parent.ino !== dir.ino || parent.dev !== dir.dev) return false
          const current = lstatSync(file)
          return current.isFile() && current.dev === before.dev && current.ino === before.ino &&
            current.nlink === 1 && current.ctimeMs === before.ctimeMs && current.size === before.size
        } catch {
          return false
        }
      },
    }
  } finally {
    await handle.close()
  }
}

export async function readPatch(root: string): Promise<ProjectServer[]> {
  return (await readSnapshot(root)).servers
}

function missing(error: NodeJS.ErrnoException): undefined {
  if (error.code !== 'ENOENT') throw error
}
