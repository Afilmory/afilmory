import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PhotoWorld } from '../../../../testing/fake-photo-world'
import { createPhotoWorld, photoRow } from '../../../../testing/fake-photo-world'
import { ManagedStorageService } from '../../../platform/managed-storage/managed-storage.service'
import { StorageDeletionOutboxService } from '../deletion/storage-deletion-outbox.service'
import { PhotoAssetService } from './photo-asset.service'
import { PhotoRetagService } from './photo-retag.service'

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

function ref(storageKey: string, referenceType = 'photo.asset') {
  return { tenantId: 'tenant-1', providerKey: 'b2-managed', storageKey, referenceType, referenceId: 'a', size: 1 }
}

function livePhoto() {
  const row = photoRow({ storageKey: 'a.jpg' })
  ;(row.manifest as { data: Record<string, unknown> }).data.video = {
    type: 'live-photo',
    s3Key: 'a.mov',
    videoUrl: 'https://cdn.example/a.mov',
  }
  return row
}

function createHarness(world: PhotoWorld, current: 'managed' | 's3' = 'managed') {
  const storageConfigs = { managed: MANAGED, s3: OWN_S3 }
  const photoBuilderService = {
    createBuilder: () => {
      const builder = {
        config: storageConfigs[current] as { provider: string },
        ensurePluginsReady: async () => {},
        getStorageManager: () => world.storageManager(builder.config),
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
  const storageClientFactory = { create: (config: { provider: string }) => world.storageManager(config) }
  const outbox = new StorageDeletionOutboxService(
    world.dbAccessor as never,
    photoStorageService as never,
    storageClientFactory as never,
  )
  const manifestSyncService = { recordDraftsOn: async () => [{}], emitChanged: () => {} }
  const retagService = new PhotoRetagService(
    world.dbAccessor as never,
    photoStorageService as never,
    storageClientFactory as never,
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
    {} as never,
    {} as never,
    managedStorageService,
    {} as never,
    manifestSyncService as never,
    {} as never,
    {} as never,
    retagService,
  )
  let clock = Date.now()
  const drain = async () => {
    clock += 2 * 60 * 60 * 1000
    await outbox.drainDue({ now: new Date(clock) })
  }
  return { service, drain }
}

describe('retagging moves a photo completely or not at all', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
    world.table('photo_asset').push(livePhoto())
    world.table('managed_storage_file_reference').push(ref('a.jpg'), ref('a.mov', 'photo.asset.video'))
    world.put('managed', 'a.jpg', 'a.mov')
  })

  it('moves the files, the record and its quota references together', async () => {
    const { service, drain } = createHarness(world)

    await service.updateAssetTags('asset-a', ['trip'])
    await drain()

    expect(world.keys('managed')).toEqual(['trip/a.jpg', 'trip/a.mov'])
    expect(world.table('photo_asset').map(row => row.storageKey)).toEqual(['trip/a.jpg'])
    expect(
      world
        .table('managed_storage_file_reference')
        .map(row => row.storageKey)
        .sort(),
    ).toEqual(['trip/a.jpg', 'trip/a.mov'])
  })

  it('leaves the photo where its record says when the database write fails', async () => {
    world.failingTables.add('photo_asset')
    const { service, drain } = createHarness(world)

    await expect(service.updateAssetTags('asset-a', ['trip'])).rejects.toThrow()
    await drain()

    expect(world.keys('managed')).toEqual(['a.jpg', 'a.mov'])
    expect(world.table('photo_asset').map(row => row.storageKey)).toEqual(['a.jpg'])
  })

  it('leaves nothing half-moved when the live photo video cannot be moved', async () => {
    world.bucket('managed').failingUploads.add('trip/a.mov')
    const { service, drain } = createHarness(world)

    await expect(service.updateAssetTags('asset-a', ['trip'])).rejects.toThrow()
    await drain()

    expect(world.keys('managed')).toEqual(['a.jpg', 'a.mov'])
    expect(world.table('photo_asset').map(row => row.storageKey)).toEqual(['a.jpg'])
  })

  it('moves a managed photo in managed storage even after the workspace switched to its own storage', async () => {
    world.put('s3', 'a.jpg')
    const { service, drain } = createHarness(world, 's3')

    await service.updateAssetTags('asset-a', ['trip'])
    await drain()

    expect(world.keys('managed')).toEqual(['trip/a.jpg', 'trip/a.mov'])
    expect(world.keys('s3')).toEqual(['a.jpg'])
  })
})
