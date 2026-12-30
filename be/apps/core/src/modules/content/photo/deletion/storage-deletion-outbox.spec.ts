import { describe, expect, it, vi } from 'vitest'

import { createPhotoWorld, photoRow } from '../../../../testing/fake-photo-world'
import { StorageDeletionOutboxService } from './storage-deletion-outbox.service'

vi.mock('@afilmory/env', () => ({ env: { NODE_ENV: 'test' } }))

const LATER = () => new Date(Date.now() + 2 * 60 * 60 * 1000)

function createOutbox(world = createPhotoWorld(), configured = true) {
  const photoStorageService = {
    resolveStorageConfigByProviderKey: async () => (configured ? { provider: 'managed' } : null),
  }
  const outbox = new StorageDeletionOutboxService(
    world.dbAccessor as never,
    photoStorageService as never,
    {
      create: (config: { provider: string }) => world.storageManager(config),
    } as never,
  )
  const enqueue = async (storageKey: string, extra: Record<string, unknown> = {}) =>
    await outbox.enqueueOn(world.db as never, [
      {
        tenantId: 'tenant-1',
        storageProvider: 'managed',
        providerKey: 'b2-managed',
        objectKind: 'original',
        storageKey,
        reason: 'photo.delete',
        ...extra,
      },
    ])
  return { world, outbox, enqueue }
}

describe('storageDeletionOutboxService', () => {
  it('deletes the object and drops the entry', async () => {
    const { world, outbox, enqueue } = createOutbox()
    world.put('managed', 'a.jpg')
    await enqueue('a.jpg')

    expect(await outbox.drainDue()).toEqual(['deleted'])
    expect(world.keys('managed')).toEqual([])
    expect(world.table('storage_deletion_outbox')).toEqual([])
  })

  it('leaves an object alone when a photo was uploaded to the same key before the worker ran', async () => {
    const { world, outbox, enqueue } = createOutbox()
    world.put('managed', 'a.jpg', '.afilmory/thumbnails/a.jpg')
    await enqueue('a.jpg')
    await enqueue('.afilmory/thumbnails/a.jpg', { objectKind: 'thumbnail', photoId: 'a' })
    world.table('photo_asset').push(photoRow({ storageKey: 'a.jpg' }))

    expect(await outbox.drainDue()).toEqual(['still-referenced', 'still-referenced'])
    expect(world.keys('managed')).toEqual(['.afilmory/thumbnails/a.jpg', 'a.jpg'])
  })

  it('keeps a live photo video another photo now names', async () => {
    const { world, outbox, enqueue } = createOutbox()
    world.put('managed', 'a.mov')
    await enqueue('a.mov', { objectKind: 'video' })
    const row = photoRow({ storageKey: 'a.HEIC' })
    ;(row.manifest as { data: Record<string, unknown> }).data.video = { type: 'live-photo', s3Key: 'a.mov' }
    world.table('photo_asset').push(row)

    expect(await outbox.drainDue()).toEqual(['still-referenced'])
    expect(world.keys('managed')).toEqual(['a.mov'])
  })

  it('retries a failed delete later instead of dropping it', async () => {
    const { world, outbox, enqueue } = createOutbox()
    world.put('managed', 'a.jpg')
    world.bucket('managed').failingDeletes.add('a.jpg')
    await enqueue('a.jpg')

    expect(await outbox.drainDue()).toEqual(['retry'])
    expect(await outbox.drainDue()).toEqual([])
    expect(await outbox.drainDue({ now: LATER() })).toEqual(['deleted'])
    expect(world.keys('managed')).toEqual([])
  })

  it('marks an entry failed, and keeps it, when its storage is no longer configured', async () => {
    const { world, outbox, enqueue } = createOutbox(createPhotoWorld(), false)
    await enqueue('a.jpg')

    expect(await outbox.drainDue()).toEqual(['failed'])
    expect(world.table('storage_deletion_outbox')).toEqual([
      expect.objectContaining({ status: 'failed', storageKey: 'a.jpg' }),
    ])
  })

  it('does not run an upload intent before its grace period, nor once the upload committed', async () => {
    const { world, outbox } = createOutbox()
    world.put('managed', 'a.jpg', 'b.jpg')
    const entry = (storageKey: string) => ({
      tenantId: 'tenant-1',
      storageProvider: 'managed',
      providerKey: 'b2-managed',
      objectKind: 'original' as const,
      storageKey,
      reason: 'upload.intent' as const,
    })
    await outbox.enqueueOn(world.db as never, [entry('a.jpg'), entry('b.jpg')], { delayMs: 60 * 60 * 1000 })
    await outbox.clearUploadIntentsOn(world.db as never, { tenantId: 'tenant-1', providerKey: 'b2-managed' }, ['a.jpg'])

    expect(await outbox.drainDue()).toEqual([])
    expect(await outbox.drainDue({ now: LATER() })).toEqual(['deleted'])
    expect(world.keys('managed')).toEqual(['a.jpg'])
  })
})
