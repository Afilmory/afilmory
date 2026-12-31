import type { SessionResponse, WorkspaceRole } from './api/session'

/** The signed-in user's role in the workspace this dashboard is for; null when unknown. */
export function workspaceRoleOf(
  session: Pick<SessionResponse, 'requestedMembership'> | null | undefined,
): WorkspaceRole | null {
  return session?.requestedMembership?.role ?? null
}

/** Billing (plan, usage, overview) is owner-only on the server (`@TenantRoles('owner')` on the billing controller). */
export function canReadBilling(role: WorkspaceRole | null | undefined): boolean {
  return role === 'owner'
}
