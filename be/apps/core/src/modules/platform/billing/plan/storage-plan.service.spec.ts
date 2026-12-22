import { describe, expect, it } from 'vitest'

import { StoragePlanService } from './storage-plan.service'

const GB = 1024 ** 3
const MB = 1024 ** 2

function createService(input: { includedBytes: number, provider?: object | null, storagePlanId: string | null }) {
  const db = {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => [{ storagePlanId: input.storagePlanId }] }) }),
    }),
  }
  return new StoragePlanService(
    { get: () => db } as never,
    {
      getManagedStorageProvider: async () => (input.provider === undefined ? { id: 'managed-b2' } : input.provider),
      getStoragePlanPricing: async () => ({}),
      getStoragePlanProducts: async () => ({}),
      getStoragePlanCatalog: async () => ({
        'managed-1gb': { capacityBytes: 100 * MB, name: 'Free storage' },
        'managed-50gb': { capacityBytes: 50 * GB, name: '50 GB' },
      }),
    } as never,
    { getIncludedStorageBytes: () => input.includedBytes, getPlanIdForTenant: async () => 'pro' } as never,
  )
}

describe('storagePlanService quota', () => {
  it.each([
    ['free workspace gets the free allowance', 0, 'managed-1gb', 100 * MB],
    ['included storage replaces the free allowance', 10 * GB, 'managed-1gb', 10 * GB],
    ['a purchased plan adds to the included storage', 10 * GB, 'managed-50gb', 60 * GB],
    ['a workspace without any storage plan keeps what its plan includes', 10 * GB, null, 10 * GB],
    ['unlimited plans stay unlimited', Number.POSITIVE_INFINITY, 'managed-1gb', null],
  ])('%s', async (_name, includedBytes, storagePlanId, expected) => {
    const service = createService({ includedBytes, storagePlanId })

    await expect(service.getQuotaForTenant('tenant-1')).resolves.toMatchObject({ totalBytes: expected })
  })

  it.each([
    ['free storage on the free plan', 0, 'managed-1gb', { capacityBytes: 100 * MB, name: 'Free storage' }],
    [
      'the included storage in place of the free one',
      10 * GB,
      'managed-1gb',
      { capacityBytes: 10 * GB, name: 'Managed Storage • 10GB' },
    ],
    ['a purchased plan as it was sold', 10 * GB, 'managed-50gb', { capacityBytes: 50 * GB, name: '50 GB' }],
    ['unlimited storage', Number.POSITIVE_INFINITY, 'managed-1gb', { capacityBytes: null, name: 'Managed Storage' }],
  ])('names %s', async (_name, includedBytes, storagePlanId, expected) => {
    const service = createService({ includedBytes, storagePlanId })

    await expect(service.getPlanSummaryForTenant('tenant-1')).resolves.toMatchObject(expected)
  })

  it('describes the storage a plan starts with', async () => {
    await expect(createService({ includedBytes: 0, storagePlanId: null }).getBaseStorageBytes('free')).resolves.toBe(
      100 * MB,
    )
    await expect(
      createService({ includedBytes: 10 * GB, storagePlanId: null }).getBaseStorageBytes('pro'),
    ).resolves.toBe(10 * GB)
  })

  it('reports no storage when the platform does not offer managed storage', async () => {
    const service = createService({ includedBytes: 10 * GB, provider: null, storagePlanId: null })

    await expect(service.getBaseStorageBytes('pro')).resolves.toBeUndefined()
  })
})
