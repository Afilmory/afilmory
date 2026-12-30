import { Buffer } from 'node:buffer'

import { StorageFactory } from '@afilmory/builder/storage/index.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PhotoWorld } from '../../../../testing/fake-photo-world'
import { createPhotoWorld, photoRow } from '../../../../testing/fake-photo-world'
import { ManagedStorageService } from '../../../platform/managed-storage/managed-storage.service'
import { StorageDeletionOutboxService } from '../deletion/storage-deletion-outbox.service'
import { PhotoCommitRecorder } from '../storage/photo-commit-recorder'
import { PhotoAssetService } from './photo-asset.service'

vi.mock('@afilmory/env', () => ({ env: { NODE_ENV: 'test' } }))
vi.mock('@core/modules/platform/tenant/tenant.context', () => ({
  requireTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
  getTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
}))

const UPLOAD_PROVIDER = 'fake-upload'
const STORAGE = { provider: UPLOAD_PROVIDER, bucket: 'managed' }
const THUMB = (photoId: string) => `.afilmory/thumbnails/${photoId}.jpg`
function basename(key: string) {
  return key
    .split('/')
    .pop()!
    .replace(/\.[^.]+$/, '')
}

function file(filename: string, contents = filename) {
  const isVideo = filename.endsWith('.mov')
  return { filename, buffer: Buffer.from(contents), contentType: isVideo ? 'video/quicktime' : 'image/jpeg' }
}

interface UploadHarnessOptions {
  /** Keys whose manifest cannot be generated. */
  failingProcessing?: string[]
  onProcessed?: (key: string) => void
}

function createHarness(world: PhotoWorld, options: UploadHarnessOptions = {}) {
  // Uploads go through a TransactionalStorageManager, which builds its provider from the factory.
  StorageFactory.registerProvider(UPLOAD_PROVIDER, () => world.storageManager({ provider: UPLOAD_PROVIDER }) as never)
  const failing = new Set(options.failingProcessing ?? [])
  const photoBuilderService = {
    createBuilder: () => {
      const builder = {
        storageManager: null as null | { uploadFile: (key: string, data: Buffer) => Promise<unknown> },
        setStorageManager: (manager: typeof builder.storageManager) => {
          builder.storageManager = manager
        },
        ensurePluginsReady: async () => {},
        getStorageManager: () => builder.storageManager ?? world.storageManager({ provider: UPLOAD_PROVIDER }),
      }
      return builder
    },
    applyStorageConfig: () => {},
    processPhotoFromStorageObject: async (
      object: { key: string },
      processing: {
        builder: { storageManager: { uploadFile: (key: string, data: Buffer) => Promise<unknown> } }
        livePhotoMap?: Map<string, { key: string }>
      },
    ) => {
      if (failing.has(object.key)) {
        return null
      }
      const id = basename(object.key)
      // The thumbnail plugin writes through the builder's storage manager while processing.
      await processing.builder.storageManager.uploadFile(THUMB(id), Buffer.from('thumb'))
      options.onProcessed?.(object.key)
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
  const target = { storageProvider: UPLOAD_PROVIDER, providerKey: 'managed-provider', storageConfig: STORAGE }
  const photoStorageService = {
    resolveConfigForTenant: async () => ({ builderConfig: {}, storageConfig: STORAGE }),
    resolveCurrentStorageTarget: async () => target,
    resolveRecordStorageTarget: async () => target,
    resolveStorageConfigByProviderKey: async () => STORAGE,
  }
  const billingPlanService = {
    getQuotaForTenant: async () => ({ maxUploadSizeMb: null, libraryItemLimit: null }),
    ensurePhotoProcessingAllowance: async () => {},
  }
  const managedStorageService = new ManagedStorageService(world.dbAccessor as never)
  const outbox = new StorageDeletionOutboxService(
    world.dbAccessor as never,
    photoStorageService as never,
    {
      create: () => world.storageManager({ provider: UPLOAD_PROVIDER }),
    } as never,
  )
  const service = new PhotoAssetService(
    world.dbAccessor as never,
    photoBuilderService as never,
    photoStorageService as never,
    billingPlanService as never,
    { recordEvent: async () => {} } as never,
    { getQuotaForTenant: async () => ({ totalBytes: null }) } as never,
    managedStorageService,
    { enqueueGalleryPublished: async () => {} } as never,
    { recordDraftsOn: async () => [], emitChanged: () => {} } as never,
    {} as never,
    new PhotoCommitRecorder(outbox, managedStorageService),
    {} as never,
  )
  // Runs the outbox worker as if the upload grace period had passed.
  const drain = async () => {
    await outbox.drainDue({ now: new Date(Date.now() + 2 * 60 * 60 * 1000) })
  }
  return { service, drain }
}

describe('uploads never leave files without records, or records without files', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
  })

  it('keeps the files of photos already saved when a later photo in the batch fails', async () => {
    const { service } = createHarness(world, { failingProcessing: ['B.jpg'] })

    await expect(service.uploadAssets([file('A.jpg'), file('B.jpg')])).rejects.toThrow()

    expect(world.table('photo_asset').map(row => row.storageKey)).toEqual(['A.jpg'])
    expect(world.keys(UPLOAD_PROVIDER)).toEqual([THUMB('A'), 'A.jpg'])
  })

  it('keeps a saved photo\'s files when the client disconnects after it was saved', async () => {
    const controller = new AbortController()
    const { service } = createHarness(world)
    let saved = 0

    await expect(
      service.uploadAssets([file('A.jpg'), file('B.jpg')], {
        abortSignal: controller.signal,
        progress: async (event) => {
          if (event.type === 'action' && ++saved === 1) {
            controller.abort()
          }
        },
      }),
    ).rejects.toThrow()

    expect(world.table('photo_asset').map(row => row.storageKey)).toEqual(['A.jpg'])
    expect(world.keys(UPLOAD_PROVIDER)).toEqual([THUMB('A'), 'A.jpg'])
  })

  it('does not upload anything once the client has gone, before flushing', async () => {
    const controller = new AbortController()
    const { service } = createHarness(world, { onProcessed: () => controller.abort() })

    await expect(service.uploadAssets([file('A.jpg')], { abortSignal: controller.signal })).rejects.toThrow()

    expect(world.bucket(UPLOAD_PROVIDER).uploaded).toEqual([])
    expect(world.table('photo_asset')).toEqual([])
  })

  it('saves a photo and its quota references together, or neither', async () => {
    world.failingTables.add('managed_storage_file_reference')
    const { service } = createHarness(world)
    const storage = {
      ...STORAGE,
      provider: 'managed',
      providerKey: 'managed-provider',
      tenantId: 'tenant-1',
      upstream: { provider: 'b2' },
    }
    StorageFactory.registerProvider('managed', () => world.storageManager({ provider: UPLOAD_PROVIDER }) as never)
    ;(
      service as unknown as { photoStorageService: { resolveConfigForTenant: () => unknown } }
    ).photoStorageService.resolveConfigForTenant = async () => ({
      builderConfig: {},
      storageConfig: storage,
    })

    await expect(service.uploadAssets([file('A.jpg'), file('A.mov')])).rejects.toThrow()

    expect(world.table('photo_asset')).toEqual([])
    expect(world.keys(UPLOAD_PROVIDER)).toEqual([])
  })

  it('leaves the files of an upload that never saved its row to the upload sweeper', async () => {
    world.failingInserts.add('A.jpg')
    for (const key of ['A.jpg', THUMB('A')]) {
      world.bucket(UPLOAD_PROVIDER).failingDeletes.add(key)
    }
    const { service, drain } = createHarness(world)

    await expect(service.uploadAssets([file('A.jpg')])).rejects.toThrow()
    await drain()

    expect(world.keys(UPLOAD_PROVIDER)).toEqual([])
  })

  it('uploads the new bytes instead of adopting an object left at the same key', async () => {
    world.put(UPLOAD_PROVIDER, 'A.jpg')
    const { service } = createHarness(world)

    await service.uploadAssets([file('A.jpg', 'new bytes')])

    expect(world.bucket(UPLOAD_PROVIDER).uploaded).toContain('A.jpg')
  })

  it('keeps an existing photo\'s thumbnail when attaching a video to it fails', async () => {
    world.table('photo_asset').push(photoRow({ storageKey: 'a.jpg', storageProvider: UPLOAD_PROVIDER }))
    world.put(UPLOAD_PROVIDER, 'a.jpg', THUMB('a'))
    world.failingInserts.add('a.jpg')
    const { service, drain } = createHarness(world)

    await expect(service.uploadAssets([file('a.mov')])).rejects.toThrow()
    await drain()

    expect(world.keys(UPLOAD_PROVIDER)).toEqual([THUMB('a'), 'a.jpg'])
  })
})
