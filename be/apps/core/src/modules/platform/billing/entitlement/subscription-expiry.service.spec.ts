import 'reflect-metadata'

import { describe, expect, it, vi } from 'vitest'

import { SubscriptionExpiryService } from './subscription-expiry.service'

describe('subscriptionExpiryService', () => {
  it('ends every cancelled subscription even when one of them fails', async () => {
    const expireEndedSubscription = vi
      .fn()
      .mockRejectedValueOnce(new Error('cloudflare is down'))
      .mockResolvedValue({ applicationPlanId: 'free', storagePlanId: null })
    const service = new SubscriptionExpiryService({} as never, { expireEndedSubscription } as never)
    vi.spyOn(service, 'listEnded').mockResolvedValue([
      { id: 'subscription-1', tenantId: 'tenant-1' },
      { id: 'subscription-2', tenantId: 'tenant-2' },
    ])

    await service.sweep()

    expect(expireEndedSubscription.mock.calls).toEqual([
      ['subscription-1', 'tenant-1'],
      ['subscription-2', 'tenant-2'],
    ])
  })
})
