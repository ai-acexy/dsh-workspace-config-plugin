export interface WorkspaceStatus {
  phase: 'ready' | 'starting' | 'degraded' | 'blocked' | 'suspended' | 'paused' | 'pending'
  summary: string
  modelUnavailable?: boolean
}

type SimplePhase = 'defaults' | 'revoked' | 'deferred' | 'checking' | 'starting'

export interface OperationResult {
  phase: WorkspaceStatus['phase'] | SimplePhase | 'error'
  summary: string
}

export function outcome(phase: SimplePhase): OperationResult {
  return { phase, summary: phase }
}

export function failure(summary: string): OperationResult {
  return { phase: 'error', summary }
}
