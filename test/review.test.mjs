import assert from 'node:assert/strict'
import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { confirmLaunch, resolveLaunch } from '../dist/review.js'

test('require one exact Host rule and explicit permission for Agent tools', async () => {
  await mkdir('.cache', { recursive: true })
  const base = await mkdtemp(join(process.cwd(), '.cache', 'rule-'))
  const root = join(base, 'workspace')
  await mkdir(root)
  const server = { name: 'shared', enabled: true, command: 'example-mcp', args: ['--read-only'] }
  const executable = join(base, server.command)
  await writeFile(executable, 'inert fixture', { mode: 0o700 })
  const rule = { root, executable, server: server.name, args: server.args, preset: 'standard', allowAgentTools: true }
  const resolve = rules => resolveLaunch(root, server, rules)
  const first = await resolve([rule])
  assert.equal(first.executable, executable)
  await writeFile(executable, 'changed inert fixture')
  assert.notEqual((await resolve([rule])).identity, first.identity)
  for (const mismatch of [
    { root: base }, { preset: 'chat' }, { server: 'other' }, { allowAgentTools: false }, { args: [] },
  ]) await assert.rejects(resolve([{ ...rule, ...mismatch }]))
  await assert.rejects(resolve([rule, rule]))
  await assert.rejects(resolveLaunch(root, { ...server, enabled: false }, [rule]))
  const local = join(root, server.command)
  await writeFile(local, 'project fixture', { mode: 0o700 })
  await assert.rejects(resolve([{ ...rule, executable: local }]))
  await mkdir(join(base, 'links'))
  const link = join(base, 'links', server.command)
  await symlink(executable, link)
  await assert.rejects(resolve([{ ...rule, executable: link }]))
  for (const command of ['sh', 'node', 'npm', 'python3']) {
    await assert.rejects(resolveLaunch(root, { ...server, command }, [{ ...rule, executable: join(base, command) }]),
      /No trusted Host rule/)
  }
})

function terminal() {
  const input = new PassThrough()
  const output = new PassThrough()
  input.isTTY = output.isTTY = true
  let review = ''
  output.on('data', chunk => { review += chunk })
  return {
    input, output,
    challenge() {
      const match = review.match(/Type ([0-9a-f]{8}) to authorize/)
      assert.ok(match)
      assert.match(review, /common inherit/)
      return match[1]
    },
  }
}

test('bind the terminal answer to a single pending review and reject cancellation or replay', async () => {
  const owner = { id: 'test', environment: 'local' }
  const ask = (io, signal = new AbortController().signal) =>
    confirmLaunch(owner, [], ['common inherit'], signal, io.input, io.output)
  const first = terminal()
  const pending = ask(first)
  assert.equal(await ask(terminal()), false)
  const code = first.challenge()
  first.input.write(code + '\n')
  assert.equal(await pending, true)
  const next = terminal()
  const repeat = ask(next)
  next.input.write(code + '\n')
  assert.equal(await repeat, false)
  const controller = new AbortController()
  const cancelled = ask(terminal(), controller.signal)
  controller.abort()
  assert.equal(await cancelled, false)
  const pipe = terminal()
  pipe.input.isTTY = false
  assert.equal(await ask(pipe), false)
})
