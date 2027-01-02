import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-workspace'
import { realpathSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import type { WorkspaceOwner } from '../trust.js'

// A session can keep the path used to open the workspace after the registry canonicalizes it.
export function matchesRoot(cwd: string | undefined, root: string) {
  if (!cwd || !isAbsolute(cwd)) return false
  if (cwd === root) return true
  try {
    return realpathSync(cwd) === root
  } catch {
    return false
  }
}

export function resolveOwner(ctx: Context, agent: Agent) {
  const registry = ctx.workspaceRegistry
  const workspace = registry.resolveBySession(agent.session.id)
  if (!workspace) return
  const environment = workspace.defaultEnvironmentId
  return { id: workspace.id, environment, root: registry.environments.mainDirectory(environment) }
}

export function sameOwner(current: WorkspaceOwner | undefined, expected: WorkspaceOwner) {
  return current?.id === expected.id && current.environment === expected.environment && current.root === expected.root
}
