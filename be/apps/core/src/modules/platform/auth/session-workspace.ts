import type { TenantContext } from '../tenant/tenant.types'
import { effectiveTenantStatus } from '../tenant/tenant-availability'

/**
 * The workspace the request host names, as the session reports it. `status` lets clients tell a pending placeholder
 * (registration) from a suspended or inactive workspace; both carry `isPlaceholder`.
 */
export function serializeRequestedWorkspace(source: TenantContext | null) {
  if (!source) {
    return null
  }

  return {
    isPlaceholder: source.isPlaceholder ?? source.tenant.status !== 'active',
    requestedSlug: source.requestedSlug,
    ...source.tenant,
    status: effectiveTenantStatus(source.tenant),
  }
}
