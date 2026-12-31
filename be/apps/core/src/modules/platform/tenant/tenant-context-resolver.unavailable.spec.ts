import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { TenantRecord } from './tenant.types'
import { TenantContextResolver } from './tenant-context-resolver.service'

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

function requestFor(host: string) {
  const headers: Record<string, string> = { host }
  return { req: { header: (name: string) => headers[name.toLowerCase()], path: '/api/auth/session' } } as never
}

describe('tenantContextResolver.resolveUnavailableTenant', () => {
  const repository = { findBySlug: vi.fn() }
  const systemSettings = { getSettings: vi.fn() }
  const resolver = new TenantContextResolver(
    {} as never,
    {} as never,
    {} as never,
    systemSettings as never,
    repository as never,
  )

  beforeEach(() => {
    vi.clearAllMocks()
    systemSettings.getSettings.mockResolvedValue({ baseDomain: 'afilmory.art' })
  })

  it('returns a suspended workspace the host names, which resolve() leaves out', async () => {
    repository.findBySlug.mockResolvedValue({ tenant: tenant({ status: 'suspended' }) })

    const context = await resolver.resolveUnavailableTenant(requestFor('demo.afilmory.art'))

    expect(repository.findBySlug).toHaveBeenCalledWith('demo')
    expect(context).toMatchObject({
      tenant: { id: 'tenant-1', status: 'suspended' },
      isPlaceholder: true,
      requestedSlug: 'demo',
    })
  })

  it('returns inactive and banned workspaces too', async () => {
    repository.findBySlug.mockResolvedValueOnce({ tenant: tenant({ status: 'inactive' }) })
    expect(await resolver.resolveUnavailableTenant(requestFor('demo.afilmory.art'))).not.toBeNull()

    repository.findBySlug.mockResolvedValueOnce({ tenant: tenant({ banned: true }) })
    expect(await resolver.resolveUnavailableTenant(requestFor('demo.afilmory.art'))).not.toBeNull()
  })

  it('ignores usable workspaces, which resolve() already covers', async () => {
    repository.findBySlug.mockResolvedValueOnce({ tenant: tenant({ status: 'active' }) })
    expect(await resolver.resolveUnavailableTenant(requestFor('demo.afilmory.art'))).toBeNull()

    repository.findBySlug.mockResolvedValueOnce({ tenant: tenant({ status: 'pending' }) })
    expect(await resolver.resolveUnavailableTenant(requestFor('demo.afilmory.art'))).toBeNull()
  })

  it('returns null when the host names no workspace', async () => {
    expect(await resolver.resolveUnavailableTenant(requestFor('afilmory.art'))).toBeNull()
    expect(repository.findBySlug).not.toHaveBeenCalled()
  })
})
