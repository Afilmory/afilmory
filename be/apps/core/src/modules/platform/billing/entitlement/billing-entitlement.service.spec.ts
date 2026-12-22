import { billingEntitlements, tenants } from '@afilmory/db'
import { describe, expect, it, vi } from 'vitest'

import { BillingEntitlementService } from './billing-entitlement.service'

interface EntitlementRow {
  kind: 'application_plan' | 'managed_storage'
  value: string
}

function createHarness(options: {
  entitlements: EntitlementRow[]
  managedProvider: object | null
  /** Whether the database still finds the subscription cancelled and past its period. */
  subscriptionEnded?: boolean
}) {
  const tenantUpdates: unknown[] = []
  let entitlementRows = options.entitlements.map(row => ({
    ...row,
    endsAt: null,
    rank: 1,
    sourceType: 'subscription',
    startsAt: '2026-01-01T00:00:00.000Z',
  }))
  const tx = {
    execute: async () => {},
    insert: () => ({ values: () => ({ onConflictDoUpdate: async () => {} }) }),
    select: () => ({
      from: (table: unknown) => ({
        where: () => {
          const rows = table === billingEntitlements ? entitlementRows : [{ planId: 'free' }]
          return Object.assign(Promise.resolve(rows), { limit: async () => rows })
        },
      }),
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: () => {
          if (table === tenants) {
            tenantUpdates.push({ planId: values.planId, storagePlanId: values.storagePlanId })
          }
          if (table === billingEntitlements && values.status === 'inactive') {
            entitlementRows = []
          }
          return Object.assign(Promise.resolve(), {
            returning: async () => (options.subscriptionEnded ? [{ id: 'subscription-1' }] : []),
          })
        },
      }),
    }),
  }
  const stopForTenant = vi.fn(async () => {})
  const service = new BillingEntitlementService(
    { get: () => ({ transaction: async (body: (value: typeof tx) => unknown) => await body(tx) }) } as never,
    { get: async () => 'managed', getStorageProvidersRaw: async () => [] } as never,
    { deleteDomainsForTenant: vi.fn() } as never,
    { getManagedStorageProvider: async () => options.managedProvider } as never,
    { stopForTenant } as never,
  )
  return { service, stopForTenant, tenantUpdates }
}

const PROVIDER = { config: {}, id: 'managed-b2', name: 'Managed B2', type: 'b2' }

describe('billingEntitlementService storage projection', () => {
  it.each([
    ['free', [], 1],
    ['pro', [{ kind: 'application_plan' as const, value: 'pro' }], 0],
  ])('stops pack renewals only on the free plan (%s)', async (_plan, entitlements, calls) => {
    const { service, stopForTenant } = createHarness({ entitlements, managedProvider: PROVIDER })

    await service.projectTenant('tenant-1')

    expect(stopForTenant).toHaveBeenCalledTimes(calls)
  })

  it('still settles the plan when a pack cannot be cancelled, since the sweep retries it', async () => {
    const { service, stopForTenant } = createHarness({ entitlements: [], managedProvider: PROVIDER })
    stopForTenant.mockRejectedValue(new Error('creem is down'))

    await expect(service.projectTenant('tenant-1')).resolves.toMatchObject({ applicationPlanId: 'free' })
  })

  it.each([
    ['falls back to free once a cancelled Pro is over', true, 'free'],
    ['keeps Pro when it was resumed before the sweep reached it', false, 'pro'],
  ])('%s', async (_name, subscriptionEnded, applicationPlanId) => {
    const { service } = createHarness({
      entitlements: [{ kind: 'application_plan', value: 'pro' }],
      managedProvider: PROVIDER,
      subscriptionEnded,
    })

    await expect(service.expireEndedSubscription('subscription-1', 'tenant-1')).resolves.toMatchObject({
      applicationPlanId,
    })
  })

  it('keeps the free managed storage when a workspace buys Pro without a storage plan', async () => {
    const { service, tenantUpdates } = createHarness({
      entitlements: [{ kind: 'application_plan', value: 'pro' }],
      managedProvider: PROVIDER,
    })

    await expect(service.projectTenant('tenant-1')).resolves.toEqual({
      applicationPlanId: 'pro',
      storagePlanId: 'managed-1gb',
    })
    expect(tenantUpdates).toEqual([{ planId: 'pro', storagePlanId: 'managed-1gb' }])
  })

  it('returns to the free plan and free storage once every purchase has lapsed', async () => {
    const { service } = createHarness({ entitlements: [], managedProvider: PROVIDER })

    await expect(service.projectTenant('tenant-1')).resolves.toEqual({
      applicationPlanId: 'free',
      storagePlanId: 'managed-1gb',
    })
  })

  it('uses the purchased storage plan over the free one', async () => {
    const { service } = createHarness({
      entitlements: [
        { kind: 'application_plan', value: 'pro' },
        { kind: 'managed_storage', value: 'managed-50gb' },
      ],
      managedProvider: PROVIDER,
    })

    await expect(service.projectTenant('tenant-1')).resolves.toEqual({
      applicationPlanId: 'pro',
      storagePlanId: 'managed-50gb',
    })
  })

  it('grants no managed storage when the platform has no provider for it', async () => {
    const { service } = createHarness({
      entitlements: [{ kind: 'application_plan', value: 'pro' }],
      managedProvider: null,
    })

    await expect(service.projectTenant('tenant-1')).resolves.toEqual({
      applicationPlanId: 'pro',
      storagePlanId: null,
    })
  })
})
