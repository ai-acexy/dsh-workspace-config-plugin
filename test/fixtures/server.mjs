import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const slow = process.argv[2] === 'SLOW'
if (slow && !existsSync('recovered')) await delay(12000)
const flaky = process.argv[2] === 'FLAKY'
if (flaky && process.argv[3] === 'gate' && !existsSync('recovered')) {
  appendFileSync('.proof-waiting', '1')
  for (let i = 0; !existsSync('allow-failure'); i++) {
    if (i === 1000) process.exit(1)
    await delay(25)
  }
}
if (flaky && !existsSync('recovered')) process.exit(1)
const marker = slow || flaky ? 'A' : process.argv[2]
if (!['HOST', 'A', 'B'].includes(marker)) throw new Error('Invalid test marker')
if (process.argv[3] === 'track') appendFileSync('.proof-pids', process.pid + '\n')

serveStdio(() => {
  const server = new McpServer(
    { name: 'workspace-fixture', version: '1.0.0' },
    { instructions: 'WORKSPACE_FIXTURE_' + marker + (marker === 'HOST' ? '_' + process.argv[3] : ''),
      capabilities: { tools: {}, resources: {} } },
  )
  const instance = randomUUID()
  const reply = () => ({ content: [{ type: 'text', text: 'MARKER_' + marker + ' INSTANCE_' + instance }] })
  server.registerTool('ping', { description: 'Return a synthetic marker' }, reply)
  if (marker === 'HOST') server.registerTool('host_only', { description: 'Host-only test' }, reply)
  if (marker === 'A') server.registerTool('disconnect', { description: 'End this test fixture' }, () => {
    setTimeout(() => process.exit(1), 100)
    return reply()
  })
  server.registerResource('marker', 'proof://marker', {}, uri => ({
    contents: [{ uri: uri.href, text: 'RESOURCE_' + marker + ' INSTANCE_' + instance }],
  }))
  return server
})
