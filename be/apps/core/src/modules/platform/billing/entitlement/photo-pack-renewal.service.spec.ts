import 'reflect-metadata'

import { describe, expect, it, vi } from 'vitest'

import { PhotoPackRenewalService } from './photo-pack-renewal.service'

interface SubscriptionRow {
  applicationPlanId?: string
  externalSubscriptionId: string
  id: string
  status?: string
  storagePlanId: string | null
}

function createHarness(rows: SubscriptionRow[]) {
  const updates: unknown[] = []
  const db = {
    select: () => ({ from: () => ({ innerJoin: () => ({ where: async () => rows }) }) }),
    update: () => ({ set: (values: unknown) => ({ where: async () => updates.push(values) }) }),
  }
  const service = new PhotoPackRenewalService(
    { get: () => db } as never,
    {
      getStoragePlanCatalog: async () => ({
        'managed-50gb': { capacityBytes: 1, name: '50 GB' },
        'photo-pack': { capacityBytes: 1, extraPhotos: 1000, name: 'Photo pack' },
      }),
    } as never,
  )
  const cancel = vi.spyOn(service, 'cancelAtPeriodEnd').mockResolvedValue()
  return { cancel, service, updates }
}

describe('photoPackRenewalService', () => {
  it('stops renewing packs but leaves other storage plans alone', async () => {
    const { cancel, service, updates } = createHarness([
      { externalSubscriptionId: 'sub_pack', id: '1', storagePlanId: 'photo-pack' },
      { externalSubscriptionId: 'sub_50', id: '2', storagePlanId: 'managed-50gb' },
    ])

    await service.stopForTenant('tenant-1')

    expect(cancel.mock.calls).toEqual([['sub_pack']])
    expect(updates).toEqual([expect.objectContaining({ cancelAtPeriodEnd: true, status: 'cancel_scheduled' })])
  })

  it('sweeps every workspace even when one of them fails', async () => {
    const { service } = createHarness([])
    vi.spyOn(service, 'listTenantsToStop').mockResolvedValue(['tenant-1', 'tenant-2'])
    const stop = vi
      .spyOn(service, 'stopForTenant')
      .mockRejectedValueOnce(new Error('creem is down'))
      .mockResolvedValue()

    await service.sweep()

    expect(stop.mock.calls).toEqual([['tenant-1'], ['tenant-2']])
  })

  it('waits while a failed Pro payment is still being retried', async () => {
    const { cancel, service } = createHarness([
      {
        applicationPlanId: 'pro',
        externalSubscriptionId: 'sub_pro',
        id: '1',
        status: 'billing_retry',
        storagePlanId: null,
      },
      { externalSubscriptionId: 'sub_pack', id: '2', status: 'active', storagePlanId: 'photo-pack' },
    ])

    await service.stopForTenant('tenant-1')

    expect(cancel).not.toHaveBeenCalled()
  })

  it('keeps a pack marked as renewing when the provider refuses, so a retry can stop it', async () => {
    const { cancel, service, updates } = createHarness([
      { externalSubscriptionId: 'sub_pack', id: '1', storagePlanId: 'photo-pack' },
    ])
    cancel.mockRejectedValue(new Error('creem is down'))

    await expect(service.stopForTenant('tenant-1')).rejects.toThrow('creem is down')
    expect(updates).toEqual([])
  })
})
