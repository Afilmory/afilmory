import type { WorkspaceRole } from '../auth/api/session'
import { canReadBilling } from '../auth/workspace-role'

export type NeedsYouSources = {
  conflicts: boolean
  billing: boolean
  domains: boolean
  reports: boolean
  comments: boolean
}

/** Which "Needs you" sources Home reads for this role: billing is owner-only, the rest are admin-level. */
export function selectNeedsYouSources(role: WorkspaceRole | null | undefined): NeedsYouSources {
  return {
    conflicts: true,
    billing: canReadBilling(role),
    domains: true,
    reports: true,
    comments: true,
  }
}
