import { randomUUID } from 'node:crypto'
import {
  accessSync, constants, fchmodSync, fstatSync, fsyncSync, linkSync, lstatSync, mkdirSync,
  openSync, closeSync, realpathSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { ModelSelection } from '@deepseek-ai/dsh-agent'
import { isMap, isScalar } from 'yaml'
import { parseWorkspaceDocument, patchIdentity, readPatchFile } from './config.js'

const fields = ['provider', 'id', 'reasoningEffort'] as const

function stringValue(value: string, style?: string) {
  if (style === 'QUOTE_SINGLE') return "'" + value.replaceAll("'", "''") + "'"
  if (style !== 'QUOTE_DOUBLE' && /^[a-zA-Z][\w./-]*$/.test(value) && !/^(null|true|false)$/i.test(value)) return value
  return JSON.stringify(value)
}

function unsafe(): never {
  throw new Error('Cannot safely update workspace model')
}

// Splice source ranges instead of serializing the document, including unrelated MCP settings.
export function updateModel(source: string, selection: ModelSelection): string {
  const model = {
    provider: selection.provider, id: selection.model,
    ...(selection.reasoningEffort === undefined ? {} : { reasoningEffort: selection.reasoningEffort }),
  }
  const { root, data } = parseWorkspaceDocument(source)
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const expected = { ...data, model }
  const config = isMap(root) ? root.get('model', true) : undefined
  function column(offset: number) {
    const start = source.lastIndexOf('\n', offset - 1) + 1
    return offset - start - (start === 0 && source.startsWith('\uFEFF') ? 1 : 0)
  }
  const edits: { start: number, end: number, text: string }[] = []
  function insert(start: number, text: string) { edits.push({ start, end: start, text }) }
  function insertLine(start: number, text: string) {
    const prefix = source.slice(0, start)
    const separator = prefix && prefix !== '\uFEFF' && !prefix.endsWith('\n') ? newline : ''
    insert(start, separator + text + newline)
  }
  if (config === undefined) {
    if (isMap(root) && root.flow) {
      insert(root.range![0] + 1, '"model": ' + JSON.stringify(model) + (root.items.length ? ', ' : ''))
    } else {
      const offset = source.search(/^\.\.\.(?:\s|$)/m)
      const indent = isMap(root) ? ' '.repeat(column(root.range![0])) : ''
      const lines = ['model:', ...Object.entries(model).map(([key, value]) =>
        '  ' + key + ': ' + stringValue(value))]
      insertLine(offset < 0 ? source.length : offset, lines.map(line => indent + line).join(newline))
    }
  } else {
    if (!isMap(config) || !config.range) unsafe()
    const missing = fields.filter(key => model[key] !== undefined && !config.has(key))
    if (missing.length) {
      if (config.flow) {
        const pairs = missing.map(key => JSON.stringify(key) + ': ' + JSON.stringify(model[key]))
        insert(config.range[0] + 1, pairs.join(', ') + (config.items.length ? ', ' : ''))
      } else {
        const last = config.items.at(-1)?.value
        if (!isScalar(last) || !last.range) unsafe()
        const end = source.indexOf('\n', last.range[1])
        const indent = ' '.repeat(column(config.range[0]))
        const lines = missing.map(key => indent + key + ': ' + stringValue(model[key]!))
        insertLine(end < 0 ? source.length : end + 1, lines.join(newline))
      }
    }
    for (const key of fields) {
      const value = model[key]
      const pair = config.items.find(pair => isScalar(pair.key) && pair.key.value === key)
      if (!pair) continue
      if (!isScalar(pair.key) || !pair.key.range || !isScalar(pair.value) || !pair.value.range) unsafe()
      if (pair.value.value === value) continue
      const [start, end] = pair.value.range
      if (source.slice(start, end).includes('\n')) unsafe()
      if (value !== undefined) {
        edits.push({ start, end, text: stringValue(value, pair.value.type) })
        continue
      }
      // Removing a previous effort restores the adapter default. Keep any inline comment.
      const keyStart = pair.key.range[0]
      if (source.slice(keyStart, start).includes('\n')) unsafe()
      if (config.flow) {
        const after = source.slice(end).match(/^[ \t]*,[ \t]*/)?.[0]
        const before = source.slice(0, keyStart).match(/,[ \t]*$/)?.[0]
        if (!before && !after) unsafe()
        edits.push({ start: after ? keyStart : keyStart - before!.length, end: end + (after?.length ?? 0), text: '' })
      } else {
        const tail = source.slice(end).match(/^[ \t]*(?:\r?\n|$)/)?.[0]
        const leading = tail === undefined ? keyStart : source.lastIndexOf('\n', keyStart) + 1
        const trailing = tail ?? source.slice(end).match(/^[ \t]*/)?.[0] ?? ''
        edits.push({ start: leading, end: end + trailing.length, text: '' })
      }
    }
  }
  let next = source
  for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) {
    next = next.slice(0, start) + text + next.slice(end)
  }
  if (!isDeepStrictEqual(parseWorkspaceDocument(next).data, expected)) unsafe()
  return next
}

export async function saveWorkspaceModel(root: string, model: ModelSelection, allowed: () => boolean) {
  const file = await readPatchFile(root)
  const source = file?.source ?? ''
  const next = updateModel(source, model)
  if (source === next) return
  if (!allowed() || realpathSync(root) !== root) unsafe()
  const dir = join(root, '.dsh')
  const path = join(dir, 'cordis.patch.yml')
  if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir, { mode: 0o700 })
  const parent = lstatSync(dir)
  if (!parent.isDirectory() || realpathSync(dir) !== dir) unsafe()
  if (file) accessSync(path, constants.W_OK)
  const tmp = join(dir, '.model-' + randomUUID() + '.tmp')
  const bytes = Buffer.from(next)
  const fd = openSync(tmp, 'wx', 0o600)
  let staged = true
  try {
    writeFileSync(fd, bytes)
    if (file) fchmodSync(fd, file.mode)
    fsyncSync(fd)
    const current = lstatSync(dir)
    if (current.dev !== parent.dev || current.ino !== parent.ino || realpathSync(dir) !== dir || !allowed()) unsafe()
    if (file) {
      if (!file.identity.unchanged()) unsafe()
      renameSync(tmp, path)
    } else {
      // An independent creator wins the race for a previously absent file.
      linkSync(tmp, path)
      unlinkSync(tmp)
    }
    staged = false
    const identity = patchIdentity(root, parent, fstatSync(fd), bytes)
    if (!identity.unchanged()) unsafe()
    return { previous: file?.identity.revision, identity }
  } finally {
    closeSync(fd)
    if (staged) unlinkSync(tmp)
  }
}
