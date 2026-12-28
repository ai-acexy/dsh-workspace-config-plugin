import { McpServer } from '@modelcontextprotocol/server'
import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { randomUUID } from 'node:crypto'

const marker = process.argv[2]
if (!['HOST', 'A', 'B'].includes(marker)) throw new Error('Invalid test marker')

serveStdio(() => {
  const server = new McpServer(
    { name: 'workspace-fixture', version: '1.0.0' },
    { instructions: 'WORKSPACE_FIXTURE_' + marker, capabilities: { tools: {}, resources: {} } },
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
    contents: [{ uri: uri.href, text: 'RESOURCE_' + marker }],
  }))
  return server
})
