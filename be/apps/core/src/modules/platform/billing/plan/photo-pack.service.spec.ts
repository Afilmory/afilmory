import 'reflect-metadata'

import { describe, expect, it } from 'vitest'

import { PhotoPackService } from './photo-pack.service'

const GB = 1024 ** 3

function grant(value: string, endsAt: string | null = null) {
  return { endsAt, rank: 10, sourceType: 'subscription', startsAt: '2026-01-01T00:00:00.000Z', value }
}

function createService(rows: ReturnType<typeof grant>[]) {
  const db = { select: () => ({ from: () => ({ where: async () => rows }) }) }
  return new PhotoPackService(
    { get: () => db } as never,
    {
      getStoragePlanCatalog: async () => ({
        'managed-50gb': { capacityBytes: 50 * GB, name: '50 GB' },
        'photo-pack': { capacityBytes: 10 * GB, extraPhotos: 1000, name: 'Photo pack' },
      }),
    } as never,
  )
}

describe('photoPackService', () => {
  it('adds up every pack a Pro workspace owns', async () => {
    const service = createService([grant('photo-pack'), grant('photo-pack')])

    await expect(service.getActivePacks('tenant-1', 'pro')).resolves.toEqual({
      packs: 2,
      photos: 2000,
      storageBytes: 20 * GB,
    })
  })

  it.each([
    ['a storage plan that is not a pack', [grant('managed-50gb')], 'pro' as const],
    ['a pack whose paid period is over', [grant('photo-pack', '2026-02-01T00:00:00.000Z')], 'pro' as const],
    ['packs left over after Pro ended', [grant('photo-pack')], 'free' as const],
  ])('ignores %s', async (_name, rows, planId) => {
    await expect(createService(rows).getActivePacks('tenant-1', planId)).resolves.toEqual({
      packs: 0,
      photos: 0,
      storageBytes: 0,
    })
  })
})
