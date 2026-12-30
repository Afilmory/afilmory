import { DATABASE_ONLY_PROVIDER } from '@afilmory/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PhotoWorld } from '../../../../testing/fake-photo-world'
import { createPhotoWorld, photoRow } from '../../../../testing/fake-photo-world'
import { ManagedStorageService } from '../../../platform/managed-storage/managed-storage.service'
import { PhotoAssetService } from '../assets/photo-asset.service'
import { PhotoAssetDeletionService } from './photo-asset-deletion.service'
import { StorageDeletionOutboxService } from './storage-deletion-outbox.service'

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
const OWN_S3 = { provider: 's3', bucket: 'own' }
const THUMB = (photoId: string) => `.afilmory/thumbnails/${photoId}.jpg`

function ref(storageKey: string, referenceId: string, referenceType = 'photo.asset') {
  return { tenantId: 'tenant-1', providerKey: 'b2-managed', storageKey, referenceType, referenceId, size: 1 }
}

function livePhoto(storageKey: string, videoKey: string, overrides: Record<string, unknown> = {}) {
  const row = photoRow({ storageKey, ...overrides })
  const data = (row.manifest as { data: Record<string, unknown> }).data
  data.video = { type: 'live-photo', s3Key: videoKey, videoUrl: `https://cdn.example/${videoKey}` }
  return row
}

function createHarness(world: PhotoWorld, current: 'managed' | 's3') {
  const storageConfigs = { managed: MANAGED, s3: OWN_S3 }
  const photoBuilderService = {
    createBuilder: () => {
      const builder = {
        config: null as unknown as { provider: string },
        ensurePluginsReady: async () => {},
        getStorageManager: () => world.storageManager(builder.config as never),
      }
      return builder
    },
    applyStorageConfig: (builder: { config: unknown }, config: unknown) => {
      builder.config = config
    },
  }
  const target = (storageProvider: 'managed' | 's3') => ({
    storageProvider,
    providerKey: storageProvider === 'managed' ? 'b2-managed' : 'own-s3',
    storageConfig: storageConfigs[storageProvider],
  })
  const photoStorageService = {
    resolveConfigForTenant: async () => ({ builderConfig: {}, storageConfig: storageConfigs[current] }),
    resolveRecordStorageTarget: async (_tenantId: string, storageProvider: 'managed' | 's3') => target(storageProvider),
    resolveCurrentStorageTarget: async () => target(current),
    resolveStorageConfigByProviderKey: async (_tenantId: string, storageProvider: 'managed' | 's3') =>
      storageConfigs[storageProvider],
  }
  const managedStorageService = new ManagedStorageService(world.dbAccessor as never)
  const manifestSyncService = { recordDraftsOn: async () => [], emitChanged: () => {} }
  const billingUsageService = { recordEvent: vi.fn(async () => {}) }
  const outbox = new StorageDeletionOutboxService(
    world.dbAccessor as never,
    photoStorageService as never,
    {
      create: (config: { provider: string }) => world.storageManager(config),
    } as never,
  )
  const deletionService = new PhotoAssetDeletionService(
    world.dbAccessor as never,
    photoStorageService as never,
    managedStorageService,
    outbox,
    { enqueue: async () => {} } as never,
    manifestSyncService as never,
  )

  const service = new PhotoAssetService(
    world.dbAccessor as never,
    photoBuilderService as never,
    photoStorageService as never,
    {} as never,
    billingUsageService as never,
    {} as never,
    managedStorageService,
    {} as never,
    manifestSyncService as never,
    deletionService,
    {} as never,
    {} as never,
  )
  // Runs the outbox worker, each time as if two more hours (every retry delay) had passed.
  let clock = Date.now()
  const drain = async () => {
    clock += 2 * 60 * 60 * 1000
    await outbox.drainDue({ now: new Date(clock) })
  }
  return { service, drain }
}

describe('deleting photos never leaves their files or quota behind', () => {
  let world: PhotoWorld

  beforeEach(() => {
    world = createPhotoWorld()
  })

  it('deletes a managed photo from managed storage even after the workspace switched to its own storage', async () => {
    const row = livePhoto('IMG_1.jpg', 'IMG_1.mov')
    world.table('photo_asset').push(row)
    world
      .table('managed_storage_file_reference')
      .push(ref('IMG_1.jpg', 'IMG_1'), ref('IMG_1.mov', 'IMG_1', 'photo.asset.video'))
    world.put('managed', 'IMG_1.jpg', 'IMG_1.mov', THUMB('IMG_1'))
    world.put('s3', 'IMG_1.jpg')
    const { service, drain } = createHarness(world, 's3')

    await service.deleteAssets([row.id as string], { deleteFromStorage: false })
    await drain()

    expect(world.table('photo_asset')).toEqual([])
    expect(world.keys('managed')).toEqual([])
    expect(world.table('managed_storage_file_reference')).toEqual([])
    expect(world.keys('s3')).toEqual(['IMG_1.jpg'])
  })

  it('deletes the live photo video the manifest names, not one guessed from the photo key', async () => {
    const row = livePhoto('IMG_1.HEIC', 'img_1.mov')
    world.table('photo_asset').push(row)
    world
      .table('managed_storage_file_reference')
      .push(ref('IMG_1.HEIC', 'IMG_1'), ref('img_1.mov', 'IMG_1', 'photo.asset.video'))
    world.put('managed', 'IMG_1.HEIC', 'img_1.mov', THUMB('IMG_1'))
    const { service, drain } = createHarness(world, 'managed')

    await service.deleteAssets([row.id as string], { deleteFromStorage: true })
    await drain()

    expect(world.keys('managed')).toEqual([])
    expect(world.table('managed_storage_file_reference')).toEqual([])
  })

  it('removes the generated thumbnail on the workspace\'s own storage even when the photo files are kept', async () => {
    const row = livePhoto('IMG_1.jpg', 'IMG_1.mov', { storageProvider: 's3' })
    world.table('photo_asset').push(row)
    world.put('s3', 'IMG_1.jpg', 'IMG_1.mov', THUMB('IMG_1'))
    const { service, drain } = createHarness(world, 's3')

    await service.deleteAssets([row.id as string], { deleteFromStorage: false })
    await drain()

    expect(world.keys('s3')).toEqual(['IMG_1.jpg', 'IMG_1.mov'])
  })

  it('deletes the rows first and retries a failed file delete instead of leaving earlier photos without files', async () => {
    const first = photoRow({ storageKey: 'A.jpg' })
    const second = photoRow({ storageKey: 'B.jpg' })
    world.table('photo_asset').push(first, second)
    world.table('managed_storage_file_reference').push(ref('A.jpg', 'A'), ref('B.jpg', 'B'))
    world.put('managed', 'A.jpg', 'B.jpg', THUMB('A'), THUMB('B'))
    world.bucket('managed').failingDeletes.add('B.jpg')
    const { service, drain } = createHarness(world, 'managed')

    await service.deleteAssets([first.id as string, second.id as string], { deleteFromStorage: true })
    await drain()

    expect(world.table('photo_asset')).toEqual([])
    expect(world.table('managed_storage_file_reference')).toEqual([])
    expect(world.keys('managed')).toEqual(['B.jpg'])

    await drain()
    expect(world.keys('managed')).toEqual([])
  })

  it('removes the quota references and thumbnail of a database-only record', async () => {
    const row = photoRow({ storageKey: 'gone.jpg', storageProvider: DATABASE_ONLY_PROVIDER })
    world.table('photo_asset').push(row)
    world.table('managed_storage_file_reference').push(ref('gone.jpg', 'gone'))
    world.put('managed', THUMB('gone'))
    const { service, drain } = createHarness(world, 'managed')

    await service.deleteAssets([row.id as string], { deleteFromStorage: true })
    await drain()

    expect(world.table('managed_storage_file_reference')).toEqual([])
    expect(world.keys('managed')).toEqual([])
  })
})
