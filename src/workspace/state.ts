import type { Context } from '@deepseek-ai/cordis'
import { PatchError, type Action, type PatchIdentity } from '../config.js'
import type { ActiveWorkspace } from '../mcp/activation.js'
import type { WorkspaceReview } from '../rpc.js'
import type { OperationResult } from './result.js'

export interface Inspection {
  kind: 'ineligible' | 'pending-attachment' | 'root-mismatch' | 'host-home' | 'remote' |
    'stale' | 'revoked' | 'defaults' | 'plan-only' | 'inspection-failed'
  text: string
}

export function inspection(kind: Inspection['kind'], detail = ''): Inspection {
  return { kind, text: kind + detail }
}

export interface AgentWorkspaceState {
  id: number
  pending?: Promise<void>
  preparing?: Promise<void>
  dirty: boolean
  state?: Inspection
  active?: ActiveWorkspace
  snapshot?: PatchIdentity
  once?: string
  review?: { key: string, prompt: WorkspaceReview }
  saveError?: string
  workspace?: string
  task?: Promise<OperationResult>
  outcome?: OperationResult
  operation?: AbortController
  detach?: () => void
  commands?: Context['commands']
  menu?: { signature: string, dispose: () => void }
}

function summarize(actions: Iterable<Action>): string {
  const counts = { inherit: 0, replace: 0, disable: 0, add: 0, inactive: 0 }
  for (const action of actions) counts[action]++
  return Object.entries(counts).map(([action, count]) => action + '=' + count).join(' ')
}

export function planInspection(plan: ReadonlyMap<string, Action>, model: boolean) {
  return inspection('plan-only', ' ' + summarize(plan.values()) + (model ? ' model=requested' : ''))
}

export function inspectionError(error: unknown) {
  return inspection('inspection-failed', ': ' + (error instanceof PatchError ? error.message : 'Workspace file or state unavailable'))
}
