import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { formatServices } from '../mcp/activation.js'
import { parseThemeCommand, type ThemeSchedule } from '../themes/index.js'
import type { OperationResult } from './result.js'
import type { AgentWorkspaceState } from './state.js'

export function workspaceHint(themes?: ThemeSchedule) {
  const action = themes?.action()
  return action ? '[reload | ' + action + ']' : '[reload]'
}

interface CommandOptions {
  themes?: ThemeSchedule
  current(agent: Agent): AgentWorkspaceState | undefined
  schedule(agent: Agent): void
  reload(agent: Agent, entry: AgentWorkspaceState, signal?: AbortSignal): Promise<OperationResult>
}

export function workspaceCommand(ctx: Context, options: CommandOptions): CommandDefinition {
  const { themes, current, schedule, reload } = options
  function serviceReport(entry: AgentWorkspaceState) {
    // Inherited servers can change without rebuilding the project connections.
    const host = ctx.mcpManager.list().filter(server => server.configured).map(server => server.name)
    if (entry.active) return entry.active.details(host)
    return entry.state?.kind === 'defaults' ? formatServices(new Map(), host) : ''
  }

  return {
    name: 'workspace',
    description: 'Workspace settings',
    input: { hint: '[reload]' },
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      const entry = current(agent)
      if (!entry) return { kind: 'error', text: 'Agent unavailable.' }
      const action = rawInput?.trim()
      try {
        if (action === 'reload') {
          await entry.preparing
          if (current(agent) !== entry) return { kind: 'error', text: 'Agent unavailable.' }
          const result = await reload(agent, entry, signal)
          return result.phase === 'error' ? { kind: 'error', text: result.summary }
            : { kind: 'success', text: result.summary + serviceReport(entry) }
        }
        if (action) {
          const enable = parseThemeCommand(action)
          if (enable !== undefined && !signal?.aborted && themes?.setEnabled(enable)) {
            return { kind: 'success', text: 'Workspace theme ' + (enable ? 'enabled.' : 'disabled.') }
          }
          return { kind: 'error', text: 'Usage: /workspace ' + workspaceHint(themes) }
        }
      } catch {
        return { kind: 'error', text: 'Workspace operation failed. Check status before continuing.' }
      }
      schedule(agent)
      await entry.pending
      if (current(agent) !== entry) return { kind: 'error', text: 'Agent unavailable.' }
      const status = entry.active?.status().summary ?? entry.state?.text ?? 'pending'
      const detail = entry.active && entry.state?.kind === 'inspection-failed' ? entry.state.text
        : entry.outcome && entry.outcome.summary !== status && !entry.active?.valid() ? entry.outcome.summary : ''
      const retry = !entry.task && entry.active?.canRetry()
      const report = serviceReport(entry)
      const themeAction = themes?.action()
      return {
        kind: 'success',
        text: 'Workspace settings: ' + [status, detail, entry.saveError,
          !entry.active && entry.state?.kind !== 'defaults' && 'Host defaults may apply',
          retry && 'Retry failed servers in the Workspace MCP panel',
        ].filter(Boolean).map(part => String(part).replace(/\.$/, '')).join('. ') + report +
          (themeAction ? '\nTheme: /workspace ' + themeAction : ''),
      }
    },
  }
}
