import type { Agent, ModelSelection } from '@deepseek-ai/dsh-agent'

export type ModelStatus = 'workspace' | 'session' | 'unavailable'

// The selection event is published synchronously by session.append().
const applying = new WeakSet<Agent>()
export function applyingWorkspaceModel(agent: Agent) {
  return applying.has(agent)
}

function hasSelection(agent: Agent): boolean {
  const view = agent.ctx.sessionProjections.getProjections(agent.session, ['modelSelection'])
  const selection = view.values.modelSelection
  if (!selection || view.meta.modelSelection?.error) throw new Error('Session model state unavailable')
  return selection.next !== null || selection.lastUsed !== null
}

export function matchesModel(agent: Agent, model: ModelSelection): boolean {
  const current = agent.model.current()
  return current?.provider === model.provider && current.model === model.model &&
    current.reasoningEffort === model.reasoningEffort
}

// DSH records session choices durably. Never write profile defaults or replace a
// choice made while the provider catalog was pending.
export async function applyDefaultModel(agent: Agent, model: ModelSelection, signal: AbortSignal,
  valid: () => boolean): Promise<ModelStatus> {
  if (hasSelection(agent)) return 'session'
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(10000)])
  const llm = agent.ctx.llm
  const check = async () => {
    if (!await llm.isModelInCatalog(model.provider, model.model)) return false
    deadline.throwIfAborted()
    await llm.resolveCallConfig(model, deadline)
    return true
  }
  // The catalog API takes no AbortSignal. A late result must never commit a choice.
  const cancelled = Promise.withResolvers<false>()
  const cancel = () => cancelled.resolve(false)
  deadline.addEventListener('abort', cancel, { once: true })
  try {
    deadline.throwIfAborted()
    const available = await Promise.race([check().catch(() => false), cancelled.promise])
    if (signal.aborted || !valid()) throw new Error('Stale workspace model')
    if (hasSelection(agent)) return 'session'
    if (!available || deadline.aborted) return 'unavailable'
    applying.add(agent)
    try {
      agent.model.select(model)
    } finally {
      applying.delete(agent)
    }
    return 'workspace'
  } finally {
    deadline.removeEventListener('abort', cancel)
  }
}
