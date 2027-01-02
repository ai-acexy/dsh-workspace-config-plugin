import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { WorkspaceView } from './mcp/activation.js'
import type { PanelTheme } from './themes/index.js'
import type { OperationResult } from './workspace/result.js'

export type Decision = 'once' | 'always' | 'later'
export type Operation = 'retry' | 'enable' | 'disable' | Decision
export interface WorkspaceReview {
  id: string
  deferred: boolean
  root: string
  items: Array<{
    name: string
    action: 'add' | 'replace'
    command: string
    executable: string
    args: string[]
    envNames: string[]
  }>
}

export interface WorkspacePreview extends WorkspaceView {
  theme?: PanelTheme
  workspaceId?: string
  paused: boolean
  starting: boolean
  inspectionFailed: boolean
  saveFailed: boolean
  review?: WorkspaceReview
}

interface WorkspaceControls {
  preview(agent: Agent): WorkspacePreview | undefined
  operate(agent: Agent, workspaceId: string, action: Operation,
    signal: AbortSignal, target?: string, reviewId?: string): Promise<OperationResult>
}

export function registerWorkspaceRpc(ctx: Context, workspaceConfig: WorkspaceControls) {
  // Keep the Host service's text contract separate from the panel's boolean result.
  ctx.provide('workspaceConfig', {
    preview: workspaceConfig.preview,
    async operate(...args: Parameters<WorkspaceControls['operate']>) {
      return (await workspaceConfig.operate(...args)).summary
    },
  })
  ctx.inject(['connection', 'webServer'], scope => {
    scope.connection.rpc.handle('/workspace-config', async (method, payload, signal, peer) => {
      const denied = { ok: false as const, error: {
        code: 'workspace/forbidden', message: 'Workspace unavailable.', details: {},
      } }
      if (peer.principal.kind !== 'owner' || signal.aborted) return denied
      if ((method === 'list' || method === 'panel') && typeof payload === 'string') {
        const agent = ctx.agents.get(payload as Agent['session']['id'])
        const view = agent && workspaceConfig.preview(agent)
        return { ok: true, value: view ? {
          workspaceId: view.workspaceId, paused: view.paused,
          phase: view.phase, starting: view.starting, services: view.services,
          inspectionFailed: view.inspectionFailed, saveFailed: view.saveFailed,
          modelUnavailable: view.modelUnavailable,
          ...(method === 'panel' && view.theme ? { theme: view.theme } : {}),
          // The mention menu only needs the catalog. Never send environment values or trust digests.
          review: method === 'panel' ? view.review : undefined,
        } : null }
      }
      const decision = method === 'once' || method === 'always' || method === 'later'
      if (!decision && method !== 'retry' && method !== 'enable' && method !== 'disable') return denied
      if (!payload || typeof payload !== 'object' || !('sessionId' in payload) ||
          typeof payload.sessionId !== 'string' || !('workspaceId' in payload) ||
          typeof payload.workspaceId !== 'string') return denied
      const target = 'target' in payload ? payload.target : undefined
      const reviewId = 'reviewId' in payload ? payload.reviewId : undefined
      if (reviewId !== undefined && (typeof reviewId !== 'string' || !/^[\da-f-]{36}$/.test(reviewId))) return denied
      if (decision !== (reviewId !== undefined)) return denied
      if (target !== undefined && (method !== 'retry' || typeof target !== 'string' ||
          !/^[\w-]{1,32}$/.test(target))) return denied
      const agent = ctx.agents.get(payload.sessionId as Agent['session']['id'])
      if (!agent) return denied
      try {
        const result = await workspaceConfig.operate(agent, payload.workspaceId, method, signal, target, reviewId)
        // Return only the outcome. The panel reads the updated catalog separately.
        const { phase } = result
        const success = method === 'disable' ? phase === 'revoked' : method === 'later' ? phase === 'deferred' :
          (method === 'enable' && phase === 'pending') ||
          phase === 'ready' || phase === 'degraded' || phase === 'defaults' || phase === 'blocked'
        return { ok: true, value: success }
      } catch {
        return denied
      }
    })
  })
}
