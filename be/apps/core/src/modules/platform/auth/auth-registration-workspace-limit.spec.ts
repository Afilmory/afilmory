import { ErrorCode } from '@core/errors'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthRegistrationService } from './auth-registration.service'

const session = vi.hoisted(() => ({ role: 'user' }))
const tenantContext = vi.hoisted(() => ({ value: undefined as unknown }))

vi.mock('@tsuki-hono/common', async importOriginal => ({
  ...(await importOriginal<object>()),
  HttpContext: {
    getValue: () => ({ session: { id: 'session-1' }, user: { id: 'user-1', role: session.role } }),
  },
}))
vi.mock('../tenant/tenant.context', () => ({
  getTenantContext: () => tenantContext.value,
  isPlaceholderTenantContext: () => true,
}))

type Workspace = [role: 'admin' | 'member' | 'owner', planId: 'free' | 'friend' | 'pro']

function createService(workspaces: Workspace[]) {
  const createTenant = vi.fn(async () => ({ tenant: { id: 'tenant-new', slug: 'second' } }))
  const updateTenant = vi.fn(async () => [{ id: 'tenant-new', slug: 'second' }])
  const service = new AuthRegistrationService(
    {} as never,
    { createTenant, deleteTenant: async () => {}, getById: async () => ({ tenant: { id: 'tenant-new' } }) } as never,
    { findBySlug: async () => null } as never,
    { ensureRegistrationAllowed: async () => {}, getManagedStorageProvider: async () => null } as never,
    { set: async () => {}, setMany: async () => {} } as never,
    { get: () => ({ update: () => ({ set: () => ({ where: () => ({ returning: updateTenant }) }) }) }) } as never,
    {
      createOwnerMembership: async () => {},
      listActiveForUser: async () => workspaces.map(([role, planId]) => ({ role, workspace: { planId } })),
      setSessionActiveWorkspace: async () => {},
    } as never,
  )
  return { createTenant, service, updateTenant }
}

const input = { tenant: { name: 'Second', slug: 'second' }, useSessionAccount: true }

describe('free gallery limit per account', () => {
  beforeEach(() => {
    session.role = 'user'
    tenantContext.value = undefined
  })

  it('refuses a second gallery while the account already owns a free one', async () => {
    const { createTenant, service } = createService([['owner', 'free']])

    await expect(service.registerTenant(input, new Headers())).rejects.toMatchObject({
      code: ErrorCode.BILLING_PLAN_QUOTA_EXCEEDED,
    })
    expect(createTenant).not.toHaveBeenCalled()
  })

  it('refuses it on the gallery address too, where the wizard finishes a reserved name', async () => {
    tenantContext.value = { requestedSlug: 'second', tenant: { id: 'tenant-new', slug: 'second' } }
    const { service, updateTenant } = createService([['owner', 'free']])

    await expect(service.registerTenant(input, new Headers())).rejects.toMatchObject({
      code: ErrorCode.BILLING_PLAN_QUOTA_EXCEEDED,
    })
    expect(updateTenant).not.toHaveBeenCalled()
  })

  it.each<[string, Workspace[]]>([
    ['the first gallery', []],
    ['one next to a paid gallery', [['owner', 'pro']]],
    [
      'one while only helping out in someone else\'s free gallery',
      [
        ['admin', 'free'],
        ['member', 'free'],
      ],
    ],
  ])('allows %s', async (_name, workspaces) => {
    const { service } = createService(workspaces)

    await expect(service.registerTenant(input, new Headers())).resolves.toMatchObject({ success: true })
  })

  it('does not limit superadmins', async () => {
    session.role = 'superadmin'
    const { service } = createService([['owner', 'free']])

    await expect(service.registerTenant(input, new Headers())).resolves.toMatchObject({ success: true })
  })
})
