import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PhotoWorld } from '../../../testing/fake-photo-world'
import { createPhotoWorld, photoRow } from '../../../testing/fake-photo-world'
import { PhotoAssetDeletionService } from '../../content/photo/deletion/photo-asset-deletion.service'
import { StorageDeletionOutboxService } from '../../content/photo/deletion/storage-deletion-outbox.service'
import { PhotoCommitRecorder } from '../../content/photo/storage/photo-commit-recorder'
import { ManagedStorageService } from '../../platform/managed-storage/managed-storage.service'
import { DataSyncService } from './data-sync.service'
import { ConflictResolutionStrategy } from './data-sync.types'
import { SyncMissingResolver } from './sync-missing-resolver'

vi.mock('@afilmory/env', () => ({ env: { NODE_ENV: 'test' } }))
vi.mock('@core/modules/platform/tenant/tenant.context', () => ({
  requireTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
  getTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
}))

const MANAGED = {
  provider: 'managed',
  providerKey: 'b2-managed',
  tenantId: 'tenant-1',
  upstream: { provider: 'b2' },
  basePrefix: null,
}
const THUMB = (photoId: string) => `.afilmory/thumbnails/${photoId}.jpg`
function basename(key: string) {
  return key
    .split('/')
    .pop()!
    .replace(/\.[^.]+$/, '')
}

interface HarnessOptions {
  storage?: Record<string, unknown>
  /** Storage keys whose row insert fails, as a database outage would. */
  failingInserts?: string[]
}

function createHarness(world: PhotoWorld, options: HarnessOptions = {}) {
  const storageConfig = options.storage ?? MANAGED
  const storageConfigs: Record<string, Record<string, unknown>> = {
    managed: MANAGED,
    [String(storageConfig.provider)]: storageConfig,
  }
  const processed: string[] = []
  const photoBuilderService = {
    createBuilder: () => {
      const builder = {
        config: storageConfig as { provider: string },
        ensurePluginsReady: async () => {},
        getStorageManager: () => world.storageManager(builder.config),
      }
      return builder
    },
    applyStorageConfig: (builder: { config: unknown }, config: unknown) => {
      builder.config = config
    },
    // Like the real builder with the thumbnail plugin: the thumbnail is written while processing.
    processPhotoFromStorageObject: async (
      object: { key: string },
      processing: { livePhotoMap?: Map<string, { key: string }> },
    ) => {
      processed.push(object.key)
      const id = basename(object.key)
      world.put(String(storageConfig.provider), THUMB(id))
      const video = processing.livePhotoMap?.get(object.key)
      return {
        type: 'new',
        item: {
          id,
          s3Key: object.key,
          thumbnailUrl: `https://cdn.example/${id}.jpg`,
          tags: [],
          ...(video
            ? { video: { type: 'live-photo', s3Key: video.key, videoUrl: `https://cdn.example/${video.key}` } }
            : {}),
        },
      }
    },
  }
  const target = (storageProvider: string) => ({
    storageProvider,
    providerKey: storageProvider === 'managed' ? 'b2-managed' : `own-${storageProvider}`,
    storageConfig: storageConfigs[storageProvider],
  })
  const photoStorageService = {
    resolveConfigForTenant: async () => ({ builderConfig: {}, storageConfig }),
    resolveRecordStorageTarget: async (_tenantId: string, storageProvider: string) => target(storageProvider),
    resolveCurrentStorageTarget: async () => target(String(storageConfig.provider)),
    resolveStorageConfigByProviderKey: async (_tenantId: string, storageProvider: string) =>
      storageConfigs[storageProvider],
  }
  for (const key of options.failingInserts ?? []) {
    world.failingInserts.add(key)
  }
  const billingPlanService = {
    getRemainingPhotoProcessing: async () => null,
    getQuotaForTenant: async () => ({ libraryItemLimit: null, maxSyncObjectSizeMb: null, maxUploadSizeMb: null }),
  }
  const managedStorageService = new ManagedStorageService(world.dbAccessor as never)
  const storageClientFactory = { create: (config: { provider: string }) => world.storageManager(config) }
  const outbox = new StorageDeletionOutboxService(
    world.dbAccessor as never,
    photoStorageService as never,
    storageClientFactory as never,
  )
  const deletionService = new PhotoAssetDeletionService(
    world.dbAccessor as never,
    photoStorageService as never,
    managedStorageService,
    outbox,
    { enqueue: async () => {} } as never,
    { recordDraftsOn: async () => [], emitChanged: () => {} } as never,
  )
  const service = new DataSyncService(
    { emit: async () => {} } as never,
    world.dbAccessor as never,
    photoBuilderService as never,
    photoStorageService as never,
    billingPlanService as never,
    { recordEvent: async () => {} } as never,
    { enqueueGalleryPublished: async () => {} } as never,
    { recordAppliedActions: async () => [] } as never,
    new PhotoCommitRecorder(outbox, managedStorageService),
    new SyncMissingResolver(
      world.dbAccessor as never,
      photoStorageService as never,
      storageClientFactory as never,
      deletionService,
    ),
  )
  // Runs the outbox worker, each time as if two more hours (every retry delay, upload grace) had passed.
  let clock = Date.now()
  const drain = async () => {
    clock += 2 * 60 * 60 * 1000
    await outbox.drainDue({ now: new Date(clock) })
  }
  return { service, processed, drain }
}

function missingConflict(row: Record<string, unknown>): Record<string, unknown> {
  return {
    ...row,
    syncStatus: 'conflict',
    conflictReason: 'Storage object missing in provider.',
    conflictPayload: { type: 'missing-in-storage', recordSnapshot: null, storageSnapshot: null },
  }
}

function ref(storageKey: string, referenceId: string, referenceType = 'photo.asset') {
  return { tenantId: 'tenant-1', providerKey: 'b2-managed', storageKey, referenceType, referenceId, size: 1 }
}

describe('data sync only calls a record missing when its file is really gone', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
  })

  it('does not flag records that live in another storage', async () => {
    world.table('photo_asset').push(photoRow({ storageKey: 'a.jpg', storageProvider: 'managed' }))
    world.put('managed', 'a.jpg')
    const { service } = createHarness(world, { storage: { provider: 's3', bucket: 'own' } })

    await service.runSync({ dryRun: false })

    expect(world.table('photo_asset')).toEqual([expect.objectContaining({ storageKey: 'a.jpg', syncStatus: 'synced' })])
  })

  it('does not flag records past a listing capped by maxFileLimit', async () => {
    world
      .table('photo_asset')
      .push(
        photoRow({ storageKey: 'a.jpg', storageProvider: 's3' }),
        photoRow({ storageKey: 'b.jpg', storageProvider: 's3' }),
      )
    world.put('s3', 'a.jpg')
    const { service } = createHarness(world, { storage: { provider: 's3', bucket: 'own', maxFileLimit: 1 } })

    await service.runSync({ dryRun: false })

    expect(world.table('photo_asset').map(row => row.syncStatus)).toEqual(['synced', 'synced'])
  })

  it('does not flag records the listing hides with excludeRegex', async () => {
    world.table('photo_asset').push(photoRow({ storageKey: 'raw/a.jpg', storageProvider: 's3' }))
    world.put('s3', 'raw/a.jpg')
    const { service } = createHarness(world, { storage: { provider: 's3', bucket: 'own', excludeRegex: '^raw/' } })
    const storage = world.storageManager({ provider: 's3' })
    const listImages = storage.listImages
    world.storageManager = () => ({
      ...storage,
      listImages: async () => (await listImages()).filter(object => !object.key!.startsWith('raw/')),
    })

    await service.runSync({ dryRun: false })

    expect(world.table('photo_asset').map(row => row.syncStatus)).toEqual(['synced'])
  })

  it('does not flag a record whose file a direct check still finds', async () => {
    world.table('photo_asset').push(photoRow({ storageKey: 'a.jpg' }))
    world.put('managed', 'a.jpg')
    const storage = world.storageManager({ provider: 'managed' })
    world.storageManager = () => ({ ...storage, listImages: async () => [] })
    const { service } = createHarness(world)

    await service.runSync({ dryRun: false })

    expect(world.table('photo_asset').map(row => row.syncStatus)).toEqual(['synced'])
  })

  it('still flags a record whose file is gone', async () => {
    world.table('photo_asset').push(photoRow({ storageKey: 'a.jpg' }))
    const { service } = createHarness(world)

    await service.runSync({ dryRun: false })

    expect(world.table('photo_asset').map(row => row.syncStatus)).toEqual(['conflict'])
  })
})

describe('resolving a missing-in-storage conflict in favour of storage', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
  })

  it('removes the record with its thumbnail, live photo video and quota references', async () => {
    const row = missingConflict(photoRow({ storageKey: 'a.HEIC' }))
    ;(row.manifest as { data: Record<string, unknown> }).data.video = { type: 'live-photo', s3Key: 'a.mov' }
    world.table('photo_asset').push(row)
    world.table('managed_storage_file_reference').push(ref('a.HEIC', 'a'), ref('a.mov', 'a', 'photo.asset.video'))
    world.put('managed', 'a.mov', THUMB('a'))
    const { service, drain } = createHarness(world)

    await service.resolveConflict(row.id as string, { strategy: ConflictResolutionStrategy.PREFER_STORAGE })
    await drain()

    expect(world.table('photo_asset')).toEqual([])
    expect(world.table('managed_storage_file_reference')).toEqual([])
    expect(world.keys('managed')).toEqual([])
  })

  it('keeps the record when its file turns out to exist', async () => {
    const row = missingConflict(photoRow({ storageKey: 'a.jpg' }))
    world.table('photo_asset').push(row)
    world.put('managed', 'a.jpg', THUMB('a'))
    const { service, drain } = createHarness(world)

    await service.resolveConflict(row.id as string, { strategy: ConflictResolutionStrategy.PREFER_STORAGE })
    await drain()

    expect(world.table('photo_asset')).toEqual([expect.objectContaining({ storageKey: 'a.jpg', syncStatus: 'synced' })])
    expect(world.keys('managed')).toEqual([THUMB('a'), 'a.jpg'])
  })
})

describe('data sync imports', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
  })

  it('records managed storage quota references for imported photos and their videos', async () => {
    world.put('managed', 'a.jpg', 'a.mov')
    const storage = world.storageManager({ provider: 'managed' })
    world.storageManager = () => ({
      ...storage,
      detectLivePhotos: async () => new Map([['a.jpg', { key: 'a.mov', size: 1 }]]),
    })
    const { service } = createHarness(world)

    await service.runSync({ dryRun: false })

    expect(
      world
        .table('managed_storage_file_reference')
        .map(row => [row.storageKey, row.referenceType])
        .sort(),
    ).toEqual([
      ['a.jpg', 'photo.asset'],
      ['a.mov', 'photo.asset.video'],
    ])
  })

  it('does not process an object whose photo id another photo already has, so its thumbnail is safe', async () => {
    world.table('photo_asset').push(photoRow({ storageKey: 'x/IMG.jpg' }))
    world.put('managed', 'x/IMG.jpg', 'y/IMG.jpg')
    const { service, processed } = createHarness(world)

    await service.runSync({ dryRun: false })

    expect(processed).toEqual([])
    expect(world.table('photo_asset')).toEqual([
      expect.objectContaining({ storageKey: 'x/IMG.jpg', syncStatus: 'conflict' }),
    ])
  })

  it('cleans up the thumbnail of an import whose row was never saved', async () => {
    world.put('managed', 'a.jpg')
    const { service, drain } = createHarness(world, { failingInserts: ['a.jpg'] })

    await expect(service.runSync({ dryRun: false })).rejects.toThrow('connection terminated')
    await drain()

    expect(world.keys('managed')).toEqual(['a.jpg'])
  })
})
