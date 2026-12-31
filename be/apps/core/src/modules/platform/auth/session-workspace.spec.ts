import { describe, expect, it } from 'vitest'

import type { TenantRecord } from '../tenant/tenant.types'
import { serializeRequestedWorkspace } from './session-workspace'

function tenant(overrides: Partial<TenantRecord> = {}): TenantRecord {
  return {
    id: 'tenant-1',
    slug: 'demo',
    name: 'Demo',
    planId: 'free',
    storagePlanId: null,
    banned: false,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('serializeRequestedWorkspace', () => {
  it('returns null when the request names no workspace', () => {
    expect(serializeRequestedWorkspace(null)).toBeNull()
  })

  it('reports the workspace status so a pending placeholder is distinguishable from a suspended one', () => {
    const pending = serializeRequestedWorkspace({ tenant: tenant({ status: 'pending' }), isPlaceholder: true })
    const suspended = serializeRequestedWorkspace({ tenant: tenant({ status: 'suspended' }), isPlaceholder: true })
    const inactive = serializeRequestedWorkspace({ tenant: tenant({ status: 'inactive' }), isPlaceholder: true })

    expect(pending).toMatchObject({ status: 'pending', isPlaceholder: true })
    expect(suspended).toMatchObject({ status: 'suspended', isPlaceholder: true })
    expect(inactive).toMatchObject({ status: 'inactive', isPlaceholder: true })
  })

  it('reports a banned workspace as suspended', () => {
    expect(serializeRequestedWorkspace({ tenant: tenant({ banned: true }), isPlaceholder: false })).toMatchObject({
      status: 'suspended',
    })
  })

  it('keeps the workspace fields and the requested slug', () => {
    expect(
      serializeRequestedWorkspace({ tenant: tenant(), isPlaceholder: false, requestedSlug: 'demo' }),
    ).toMatchObject({
      id: 'tenant-1',
      slug: 'demo',
      name: 'Demo',
      planId: 'free',
      requestedSlug: 'demo',
      isPlaceholder: false,
    })
  })
})
