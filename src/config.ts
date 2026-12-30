import { constants, lstatSync, realpathSync, type Stats } from 'node:fs'
import { createHash } from 'node:crypto'
import { lstat, open, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { isAlias, isMap, isNode, isScalar, parseDocument, visit } from 'yaml'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'

export interface WorkspacePatch {
  model?: ModelSelection
  servers: ProjectServer[]
  issues?: string[]
  unsupported?: string[]
}

// Report only validated server names, field positions and fixed diagnostics.
export class PatchError extends Error {}

export interface ServerTimeouts {
  startupTimeoutMs: number
  toolCallTimeoutMs: number
  closeTimeoutMs: number
}

export type ProjectServer = { name: string, enabled: false } | {
  name: string
  enabled: true
  command: string
  args: string[]
  env?: Record<string, string>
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

function requireValid(condition: unknown, reason = 'Invalid workspace configuration'): asserts condition {
  if (!condition) throw new PatchError(reason)
}

function mapping(value: unknown, section: string, fields?: string[]): Record<string, unknown> {
  requireValid(value !== null && typeof value === 'object' && !Array.isArray(value), 'Expected a mapping for ' + section)
  if (fields) {
    const extra = Object.keys(value).findIndex(key => !fields.includes(key))
    requireValid(extra < 0, 'Unsupported ' + section + ' field at position ' + (extra + 1) + '. Expected ' + fields.join(', '))
  }
  return value as Record<string, unknown>
}

function timeout(value: unknown, field: string): number {
  const limit = 2_147_483_647 // Maximum delay supported by Node timers and DSH.
  requireValid(typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= limit,
    'Expected ' + field + ' to be an integer from 1 to ' + limit)
  return value
}

function identifier(value: unknown, field: string): string {
  requireValid(typeof value === 'string' && value.length > 0 && value === value.trim() &&
    !/[\x00-\x1f\x7f-\x9f]|\$\{|\{\{/.test(value), 'Invalid or missing model.' + field)
  return value
}

function parseModel(input: unknown): ModelSelection {
  const { provider, id, reasoningEffort } = mapping(input, 'model', ['provider', 'id', 'reasoningEffort'])
  const selection: ModelSelection = { provider: identifier(provider, 'provider'), model: identifier(id, 'id') }
  // The provider validates its own effort identifiers during activation.
  if (reasoningEffort !== undefined) {
    selection.reasoningEffort = identifier(reasoningEffort, 'reasoningEffort') as ModelSelection['reasoningEffort']
  }
  return selection
}

export function parsePatch(source: string): WorkspacePatch {
  return parseWorkspaceDocument(source).patch
}

export function parseWorkspaceDocument(source: string) {
  requireValid(Buffer.byteLength(source) <= maxPatchBytes, 'Workspace configuration exceeds 64 KiB')
  const doc = parseDocument(source, { schema: 'core', strict: true, prettyErrors: false })
  requireValid(!doc.errors.length && !doc.warnings.length, 'Invalid YAML or unsupported tag')
  visit(doc, (_, node, path) => {
    requireValid(path.length <= maxYamlDepth && !isAlias(node), 'Excessive nesting or YAML alias')
    if (isNode(node)) requireValid(!node.tag && !('anchor' in node && node.anchor), 'Unsupported YAML tag or anchor')
    if (isMap(node)) {
      for (const { key } of node.items) {
        requireValid(isScalar(key) && typeof key.value === 'string' && !forbidden.has(key.value), 'Unsafe YAML key')
      }
    }
  })
  const root = doc.contents
  const empty = !root || (isScalar(root) && root.value === null && root.source === '')
  requireValid(empty || isMap(root), 'Expected a workspace mapping with model and/or mcp. Cordis patch lists are unsupported')
  const data = mapping(empty ? {} : doc.toJS({ maxAliasCount: 0 }), 'workspace', ['model', 'mcp'])
  const { model, mcp = {} } = data
  const patch: WorkspacePatch = { servers: [] }
  if (model !== undefined) patch.model = parseModel(model)
  const entries = Object.entries(mapping(mcp, 'mcp'))
  requireValid(entries.length <= maxServers, 'Too many MCP servers (maximum 64)')
  for (const [name, input] of entries) {
    requireValid(/^[A-Za-z0-9_-]{1,32}$/.test(name), 'Invalid MCP server name')
    if (input === false) {
      patch.servers.push({ name, enabled: false })
      continue
    }
    try {
      const options = mapping(input, 'the server or false to disable it')
      if ('url' in options && !('command' in options)) {
        patch.unsupported ??= []
        patch.unsupported.push(name)
        patch.issues ??= []
        patch.issues.push('mcp.' + name + ': HTTP is unsupported. Use a stdio command')
        continue
      }
      patch.servers.push(parseServer(name, options))
    } catch (error) {
      if (error instanceof PatchError) throw new PatchError('mcp.' + name + ': ' + error.message)
      throw error
    }
  }
  if (patch.issues && !patch.model && !patch.servers.length) throw new PatchError(patch.issues[0])
  return { root, data, patch }
}

function parseServer(name: string, input: unknown): ProjectServer {
  const {
    transport = 'stdio', command, args = [], env = {}, startupTimeoutMs = 60000, toolCallTimeoutMs = 60000, closeTimeoutMs = 5000,
  } = mapping(input, 'stdio', ['transport', 'command', 'args', 'env', 'startupTimeoutMs', 'toolCallTimeoutMs', 'closeTimeoutMs'])
  requireValid(transport === 'stdio', 'Expected stdio transport')
  const variables: Record<string, string> = {}
  for (const [key, value] of Object.entries(mapping(env, 'env'))) {
    requireValid(key.length > 0 && !/[\0=]/.test(key) && typeof value === 'string' && !value.includes('\0'),
      'Expected env names without "=" and string values without NUL')
    variables[key] = value
  }
  requireValid(typeof command === 'string' && command.trim() && !command.includes('\0'), 'Expected a program name or path')
  requireValid(Array.isArray(args) && args.every(arg => typeof arg === 'string' && !arg.includes('\0')),
    'Expected args to be an array of strings without NUL')
  const timeouts = {
    startupTimeoutMs: timeout(startupTimeoutMs, 'startupTimeoutMs'),
    toolCallTimeoutMs: timeout(toolCallTimeoutMs, 'toolCallTimeoutMs'),
    closeTimeoutMs: timeout(closeTimeoutMs, 'closeTimeoutMs'),
  }
  const server: ProjectServer = { name, enabled: true, command, args, timeouts }
  if (Object.keys(variables).length) server.env = variables
  return server
}

export interface PatchIdentity {
  revision: string
  unchanged(): boolean
}

export type PatchSnapshot = WorkspacePatch & PatchIdentity

export function patchIdentity(root: string, dir: Stats, before: Stats, content: Uint8Array): PatchIdentity {
  const directory = join(root, '.dsh')
  const file = join(directory, 'cordis.patch.yml')
  const digest = createHash('sha256').update(content).digest('hex')
  return {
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
}

export async function readPatchFile(root: string) {
  const directory = join(root, '.dsh')
  const file = join(directory, 'cordis.patch.yml')
  const dir = await lstat(directory).catch(missing)
  if (!dir) return
  requireValid(dir.isDirectory() && await realpath(directory) === directory)
  const before = await lstat(file).catch(missing)
  if (!before) return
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
    return {
      source: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(content),
      identity: patchIdentity(root, dir, before, content),
      mode: before.mode & 0o777,
    }
  } finally {
    await handle.close()
  }
}

export async function readSnapshot(root: string): Promise<PatchSnapshot> {
  const file = await readPatchFile(root)
  if (!file) return { servers: [], revision: 'missing', unchanged: () => false }
  return { ...parsePatch(file.source), ...file.identity }
}

export async function readPatch(root: string): Promise<ProjectServer[]> {
  return (await readSnapshot(root)).servers
}

function missing(error: NodeJS.ErrnoException): undefined {
  if (error.code !== 'ENOENT') throw error
}
