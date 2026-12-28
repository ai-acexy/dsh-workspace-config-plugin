import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
import { McpClientHost, type McpConnectionStatusHandle, type McpServerInstance } from '@deepseek-ai/dsh-mcp-client'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type { ServerTimeouts } from './config.js'

export interface ApprovedLaunch {
  readonly name: string
  readonly executable: string
  readonly args: readonly string[]
  readonly root: string
  readonly timeouts: ServerTimeouts
}

// The caller supplies a trusted launch plan and owns the returned fiber.
// Raw workspace configuration must never reach this API.
export function createScopedClient(agent: Agent, launch: ApprovedLaunch, signal: AbortSignal,
  ready?: (status: McpConnectionStatusHandle) => void) {
  let instance: McpServerInstance | undefined
  let closing: Promise<void> | undefined

  function close() {
    return closing ??= (async () => {
      const result = await instance?.dispose()
      if (instance && (!result?.closeConfirmed || result.cleanupError !== undefined)) {
        throw new Error('MCP cleanup unconfirmed')
      }
    })()
  }

  return agent.ctx.isolate('mcpClientHost').plugin({
    name: 'workspace-mcp-client',
    inject: ['tools'],
    async apply(ctx: Context) {
      if (scopeOf(ctx) !== agent || signal.aborted) throw new Error('Inactive Agent scope')
      const host = new McpClientHost(ctx)
      const config = host.validate({
        serverName: launch.name,
        transport: 'stdio',
        command: launch.executable,
        args: [...launch.args],
        cwd: launch.root,
        env: {},
        expandTemplates: false,
        failOnStartupError: true,
        toolLoading: 'eager',
        reconnect: { enabled: false },
        startupTimeoutMs: launch.timeouts.startupTimeoutMs,
        toolCallTimeoutMs: launch.timeouts.toolCallTimeoutMs,
        closeTimeoutMs: launch.timeouts.closeTimeoutMs,
      }, ['config', 'servers', launch.name])
      instance = host.mount(config)
      ctx.effect(() => close)
      const cancel = () => { void close().catch(() => ctx.logger.warn('MCP cleanup unconfirmed')) }
      signal.addEventListener('abort', cancel, { once: true })
      try {
        const status = await instance.ready
        if (signal.aborted || status.current().state !== 'connected') throw new Error('MCP activation failed')
        ready?.(status)
      } catch {
        await close()
        throw new Error('MCP activation failed')
      } finally {
        signal.removeEventListener('abort', cancel)
      }
    },
  })
}
