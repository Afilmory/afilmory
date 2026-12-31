import type { TenantRecord } from './tenant.types'

/** The status a visitor should see: a banned workspace reads as suspended. */
export function effectiveTenantStatus(tenant: Pick<TenantRecord, 'status' | 'banned'>): TenantRecord['status'] {
  return tenant.banned ? 'suspended' : tenant.status
}

/** A workspace that exists but cannot be used, as opposed to a pending placeholder still waiting for registration. */
export function isUnavailableTenant(tenant: Pick<TenantRecord, 'status' | 'banned'>): boolean {
  const status = effectiveTenantStatus(tenant)
  return status === 'suspended' || status === 'inactive'
}
