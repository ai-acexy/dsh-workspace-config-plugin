import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Context } from '@deepseek-ai/cordis'
import { McpClientHost, type McpConnectionStatusHandle, type McpServerInstance } from '@deepseek-ai/dsh-mcp-client'
import { scopeOf } from '@deepseek-ai/dsh-scope'
import type { ServerTimeouts } from '../config.js'

export interface ApprovedLaunch {
  readonly name: string
  readonly executable: string
  readonly args: readonly string[]
  readonly env?: Record<string, string>
  readonly root: string
  readonly timeouts: ServerTimeouts
}

// Preserve only known timeout codes. Messages may include private server diagnostics.
function isTimeout(error: unknown) {
  for (let depth = 0; depth < 8 && error instanceof Error; depth++, error = error.cause) {
    if ('code' in error && (error.code === 'MCP_TIMEOUT' || error.code === 'REQUEST_TIMEOUT')) return true
  }
  return false
}

// Cordis logs effect failures and can still resolve fiber.dispose(). Keep the
// instance result independently so every owner sees the same cleanup failure.
export function clientCleanup(current: () => McpServerInstance | undefined) {
  let closing: Promise<void> | undefined
  function close() {
    return closing ??= (async () => {
      const instance = current()
      const result = await instance?.dispose()
      if (instance && (!result?.closeConfirmed || result.cleanupError !== undefined)) {
        throw new Error('MCP cleanup unconfirmed')
      }
    })()
  }
  return {
    close,
    async dispose(fiber: { dispose(): Promise<void> | void }) {
      try {
        await fiber.dispose()
      } finally {
        await close()
      }
    },
  }
}

// Raw workspace configuration must never reach this API.
export function createScopedClient(agent: Agent, launch: ApprovedLaunch, signal: AbortSignal,
  ready: (status: McpConnectionStatusHandle) => void, failed: (reason: 'timeout' | 'failed') => void) {
  let instance: McpServerInstance | undefined
  const cleanup = clientCleanup(() => instance)
  const { close } = cleanup
  const fiber = agent.ctx.isolate('mcpClientHost').plugin({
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
        env: { ...launch.env },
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
        ready(status)
      } catch (error) {
        if (!signal.aborted) failed(isTimeout(error) ? 'timeout' : 'failed')
        await close()
        throw new Error('MCP activation failed')
      } finally {
        signal.removeEventListener('abort', cancel)
      }
    },
  })
  return { await: () => fiber.await(), dispose: () => cleanup.dispose(fiber) }
}
