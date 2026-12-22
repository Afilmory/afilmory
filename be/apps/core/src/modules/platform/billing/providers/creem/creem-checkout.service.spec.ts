import 'reflect-metadata'

import { describe, expect, it, vi } from 'vitest'

import { CreemCheckoutService } from './creem-checkout.service'

const OFFERS: Record<string, { applicationPlanId: string | null, storagePlanId: string | null }> = {
  prod_pack: { applicationPlanId: null, storagePlanId: 'photo-pack' },
  prod_pro: { applicationPlanId: 'pro', storagePlanId: null },
}

function createService(planId: string) {
  return new CreemCheckoutService(
    { findOfferByProduct: vi.fn(async (_provider, _environment, id: string) => OFFERS[id] ?? null) } as never,
    { getPlanIdForTenant: async () => planId } as never,
    { getPlanById: async (id: string) => (id === 'photo-pack' ? { id, isActive: true } : null) } as never,
  )
}

describe('creemCheckoutService', () => {
  it('lets a Pro workspace buy a pack and a free one buy Pro', async () => {
    await expect(
      createService('pro').ensureAllowed({ metadata: { tenantId: 't' }, productId: 'prod_pack' }),
    ).resolves.toBeUndefined()
    await expect(
      createService('free').ensureAllowed({ metadata: { planId: 'pro', tenantId: 't' }, productId: 'prod_pro' }),
    ).resolves.toBeUndefined()
  })

  it.each([
    ['a free workspace', { metadata: { storagePlanId: 'photo-pack', tenantId: 't' }, productId: 'prod_pack' }],
    ['a pack passed off as Pro', { metadata: { planId: 'pro', tenantId: 't' }, productId: 'prod_pack' }],
    [
      'a product the catalog has not seen yet',
      { metadata: { storagePlanId: 'photo-pack', tenantId: 't' }, productId: 'x' },
    ],
  ])('refuses %s', async (_name, body) => {
    await expect(createService('free').ensureAllowed(body)).rejects.toThrow('Pro')
  })

  it('refuses a pack that names no workspace, which could never be delivered', async () => {
    await expect(createService('pro').ensureAllowed({ metadata: {}, productId: 'prod_pack' })).rejects.toThrow()
  })
})
