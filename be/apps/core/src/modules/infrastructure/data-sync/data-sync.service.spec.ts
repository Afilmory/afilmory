import { DATABASE_ONLY_PROVIDER, photoAssets } from '@afilmory/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { DataSyncService } from './data-sync.service'

vi.mock('@core/modules/platform/tenant/tenant.context', () => ({
  requireTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
}))

const MB = 1024 * 1024

interface StoredObject {
  key: string
  size?: number
}

interface HarnessQuota {
  existingPhotos?: number
  libraryItemLimit: number | null
  remainingThisMonth?: number | null
  /** Where the photos live; the library limit only counts managed storage. */
  storageProvider?: 'managed' | 's3'
}

function createHarness(storageObjects: StoredObject[], quota: HarnessQuota) {
  const importedKeys: string[] = []
  // Database-only records count toward the library but are never treated as orphans.
  const records = Array.from({ length: quota.existingPhotos ?? 0 }, (_, index) => ({
    storageKey: `existing-${index}.jpg`,
    storageProvider: DATABASE_ONLY_PROVIDER,
    syncStatus: 'synced',
  }))
  const db: Record<string, unknown> = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => await fn(db),
    delete: () => ({ where: async () => [] }),
    select: () => ({ from: () => ({ where: async () => records }) }),
    insert: (table: unknown) => ({
      values: (row: { storageKey: string }) => {
        if (table !== photoAssets) {
          return Promise.resolve()
        }
        return {
          onConflictDoUpdate: async () => {
            importedKeys.push(row.storageKey)
          },
        }
      },
    }),
  }
  const storageManager = {
    detectLivePhotos: async () => new Map(),
    listAllFiles: async () => storageObjects,
    listImages: async () => storageObjects,
  }
  const billingPlanService = {
    getRemainingPhotoProcessing: async () => quota.remainingThisMonth ?? null,
    getQuotaForTenant: async () => ({
      customDomainLimit: 0,
      libraryItemLimit: quota.libraryItemLimit,
      maxSyncObjectSizeMb: 5,
      maxUploadSizeMb: 5,
      monthlyAssetProcessLimit: 300,
    }),
  }
  const recordEvent = vi.fn(async () => {})
  const service = new DataSyncService(
    { emit: async () => {} } as never,
    { get: () => db } as never,
    {
      applyStorageConfig: () => {},
      createBuilder: () => ({ ensurePluginsReady: async () => {}, getStorageManager: () => storageManager }),
      processPhotoFromStorageObject: async (object: StoredObject) => ({
        item: { id: `photo:${object.key}`, thumbnailUrl: null },
        type: 'new',
      }),
    } as never,
    {
      resolveConfigForTenant: async () => ({
        builderConfig: {},
        storageConfig: { provider: quota.storageProvider ?? 'managed' },
      }),
      resolveCurrentStorageTarget: async () => ({
        storageProvider: quota.storageProvider ?? 'managed',
        providerKey: 'provider-1',
        storageConfig: { provider: quota.storageProvider ?? 'managed' },
      }),
    } as never,
    billingPlanService as never,
    { recordEvent } as never,
    { enqueueGalleryPublished: async () => {} } as never,
    { recordAppliedActions: async () => {} } as never,
    {
      predictPhotoId: (key: string) => `photo:${key}`,
      reserveThumbnail: async () => {},
      commitOn: async () => {},
    } as never,
    {} as never,
  )

  return { importedKeys, recordEvent, service }
}

describe('dataSyncService object size limit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('skips an oversized object and still imports the ones after it', async () => {
    const { importedKeys, service } = createHarness(
      [
        { key: 'a.jpg', size: 2 * MB },
        { key: 'huge.jpg', size: 12 * MB },
        { key: 'b.jpg', size: 3 * MB },
      ],
      { libraryItemLimit: 30 },
    )

    const { actions, summary } = await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg'])
    expect(summary).toMatchObject({ errors: 0, inserted: 2, skipped: 1 })
    expect(actions.map(action => [action.storageKey, action.type, action.applied])).toEqual([
      ['a.jpg', 'insert', true],
      ['huge.jpg', 'noop', false],
      ['b.jpg', 'insert', true],
    ])
    expect(actions[1]).toMatchObject({ quotaReason: 'sync_object_size', snapshots: { after: { size: 12 * MB } } })
    expect(actions[1].reason).toContain('5 MB')
  })

  it('imports an object exactly at the limit and one whose size the provider does not report', async () => {
    const { importedKeys, service } = createHarness(
      [{ key: 'exact.jpg', size: 5 * MB }, { key: 'over.jpg', size: 5 * MB + 1 }, { key: 'unknown.jpg' }],
      { libraryItemLimit: 30 },
    )

    await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['exact.jpg', 'unknown.jpg'])
  })

  it('does not count oversized objects against the library limit', async () => {
    const { importedKeys, service } = createHarness(
      [
        { key: 'a.jpg', size: MB },
        { key: 'huge.jpg', size: 12 * MB },
        { key: 'b.jpg', size: MB },
      ],
      { libraryItemLimit: 2 },
    )

    await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg'])
  })

  it('previews the same skip without importing anything', async () => {
    const { importedKeys, service } = createHarness(
      [
        { key: 'huge.jpg', size: 12 * MB },
        { key: 'a.jpg', size: MB },
      ],
      { libraryItemLimit: 30 },
    )

    const { summary } = await service.runSync({ dryRun: true })

    expect(importedKeys).toEqual([])
    expect(summary).toMatchObject({ inserted: 1, skipped: 1 })
  })
})

describe('dataSyncService plan limits', () => {
  const bucket = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'].map(key => ({ key, size: MB }))

  it('fills the library up to its limit and skips the rest', async () => {
    const { importedKeys, service } = createHarness(bucket, { existingPhotos: 1, libraryItemLimit: 3 })

    const { actions, summary } = await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg'])
    expect(summary).toMatchObject({ errors: 0, inserted: 2, skipped: 2 })
    expect(actions.slice(2)).toMatchObject([
      { applied: false, quotaReason: 'library_items', storageKey: 'c.jpg', type: 'noop' },
      { applied: false, quotaReason: 'library_items', storageKey: 'd.jpg', type: 'noop' },
    ])
  })

  it('imports nothing new when the library is already over its limit', async () => {
    const { importedKeys, service } = createHarness(bucket, { existingPhotos: 5, libraryItemLimit: 3 })

    const { summary } = await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual([])
    expect(summary).toMatchObject({ inserted: 0, skipped: 4 })
  })

  it('stops at the monthly allowance when it is tighter than the library limit', async () => {
    const { importedKeys, recordEvent, service } = createHarness(bucket, {
      libraryItemLimit: 30,
      remainingThisMonth: 3,
    })

    const { actions } = await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
    expect(actions[3]).toMatchObject({ quotaReason: 'monthly_process', storageKey: 'd.jpg' })
    expect(recordEvent).toHaveBeenCalledWith(expect.objectContaining({ eventType: 'photo.asset.created', quantity: 3 }))
  })

  it('imports everything on a plan without limits', async () => {
    const { importedKeys, service } = createHarness(bucket, { libraryItemLimit: null })

    await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'])
  })

  it('ignores the library limit when the workspace brings its own storage', async () => {
    const { importedKeys, service } = createHarness(bucket, {
      existingPhotos: 5,
      libraryItemLimit: 3,
      storageProvider: 's3',
    })

    const { summary } = await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'])
    expect(summary).toMatchObject({ inserted: 4, skipped: 0 })
  })

  it('still holds own storage to the monthly allowance', async () => {
    const { importedKeys, service } = createHarness(bucket, {
      libraryItemLimit: 3,
      remainingThisMonth: 2,
      storageProvider: 's3',
    })

    const { actions } = await service.runSync({ dryRun: false })

    expect(importedKeys).toEqual(['a.jpg', 'b.jpg'])
    expect(actions[2]).toMatchObject({ quotaReason: 'monthly_process', storageKey: 'c.jpg' })
  })

  it('previews the same cut-off without using up any allowance', async () => {
    const { importedKeys, recordEvent, service } = createHarness(bucket, { libraryItemLimit: 3 })

    const { summary } = await service.runSync({ dryRun: true })

    expect(importedKeys).toEqual([])
    expect(summary).toMatchObject({ inserted: 3, skipped: 1 })
    expect(recordEvent).not.toHaveBeenCalled()
  })
})
