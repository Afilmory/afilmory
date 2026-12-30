import { createHash } from 'node:crypto'
import path from 'node:path'

import type { BuilderConfig, PhotoManifestItem, StorageObject } from '@afilmory/builder'
import type { StorageDeletionObjectKind } from '@afilmory/db'
import type { DrizzleDb } from '@core/database/tokens'
import {
  StorageDeletionOutboxService,
  UPLOAD_INTENT_GRACE_MS,
} from '@core/modules/content/photo/deletion/storage-deletion-outbox.service'
import { ManagedStorageService } from '@core/modules/platform/managed-storage/managed-storage.service'
import { createLogger } from '@tsuki-hono/common'
import { injectable } from 'tsyringe'

import type { StorageTarget } from './photo-storage.service'
import { livePhotoVideoKey, managedProviderKeyOf, thumbnailKeyFor } from './photo-storage-keys'
import type { TransactionalStorageManager } from './transactional-storage.manager'

const VIDEO_KEY_PATTERN = /\.(?:mov|mp4|qt)$/i

export interface PendingObject {
  storageKey: string
  objectKind: StorageDeletionObjectKind
  photoId?: string | null
}

/**
 * Keeps writes to storage and the rows that own them in step, for uploads and sync imports alike.
 * Every object written before its row exists is covered by an upload intent (an outbox entry due an
 * hour later); the transaction that saves the row cancels its intents and writes its managed
 * storage quota references, so a crash at any point leaves either a committed photo or files the
 * sweeper deletes.
 */
@injectable()
export class PhotoCommitRecorder {
  private readonly logger = createLogger('PhotoCommitRecorder')

  constructor(
    private readonly outbox: StorageDeletionOutboxService,
    private readonly managedStorageService: ManagedStorageService,
  ) {}

  /** The id the builder will give the photo at `storageKey` (see the builder's `generatePhotoId`). */
  predictPhotoId(storageKey: string, builderConfig: BuilderConfig): string {
    const baseName = path.basename(storageKey, path.extname(storageKey))
    const suffixLength = builderConfig.system?.processing?.digestSuffixLength
    if (!suffixLength || suffixLength <= 0) {
      return baseName
    }
    const digest = createHash('sha256').update(storageKey).digest('hex')
    return `${baseName}_${digest.slice(0, suffixLength)}`
  }

  /** What an object about to be written is, for its intent: thumbnail, video or original. */
  describeKey(storageKey: string, storageConfig: StorageTarget['storageConfig'], photoId: string): PendingObject {
    if (storageKey === thumbnailKeyFor(storageConfig, photoId)) {
      return { storageKey, objectKind: 'thumbnail', photoId }
    }
    return { storageKey, objectKind: VIDEO_KEY_PATTERN.test(storageKey) ? 'video' : 'original' }
  }

  /** Records intents for objects about to be written, before they are written. */
  async reserveOn(
    executor: DrizzleDb,
    tenantId: string,
    target: StorageTarget,
    objects: readonly PendingObject[],
  ): Promise<void> {
    await this.outbox.enqueueOn(
      executor,
      objects.map(object => ({
        tenantId,
        storageProvider: target.storageProvider,
        providerKey: target.providerKey,
        objectKind: object.objectKind,
        storageKey: object.storageKey,
        photoId: object.photoId ?? null,
        reason: 'upload.intent' as const,
      })),
      { delayMs: UPLOAD_INTENT_GRACE_MS },
    )
  }

  async reserveThumbnail(executor: DrizzleDb, tenantId: string, target: StorageTarget, photoId: string): Promise<void> {
    await this.reserveOn(executor, tenantId, target, [
      { storageKey: thumbnailKeyFor(target.storageConfig, photoId), objectKind: 'thumbnail', photoId },
    ])
  }

  /**
   * On the transaction that saves the row: cancels the intents of its original, video and thumbnail,
   * and records its managed storage quota references.
   */
  async commitOn(
    executor: DrizzleDb,
    params: {
      tenantId: string
      target: StorageTarget
      record: { storageKey: string, size: number | null, etag: string | null, contentType?: string | null }
      item: PhotoManifestItem
      videoObject?: StorageObject | null
    },
  ): Promise<void> {
    const { tenantId, target, item } = params
    const videoKey = livePhotoVideoKey({ version: 'v1', data: item } as never)
    await this.outbox.clearUploadIntentsOn(executor, { tenantId, providerKey: target.providerKey }, [
      params.record.storageKey,
      videoKey ?? '',
      thumbnailKeyFor(target.storageConfig, item.id),
    ])

    const providerKey = managedProviderKeyOf(target.storageConfig)
    if (!providerKey) {
      return
    }
    const upstreamProvider = (target.storageConfig as { upstream?: { provider?: string } }).upstream?.provider ?? null
    await this.managedStorageService.upsertFileReference(
      {
        tenantId,
        providerKey,
        storageProvider: upstreamProvider,
        storageKey: params.record.storageKey,
        size: params.record.size ?? null,
        contentType: params.record.contentType ?? null,
        etag: params.record.etag ?? null,
        referenceType: 'photo.asset',
        referenceId: item.id,
      },
      executor,
    )
    if (videoKey) {
      await this.managedStorageService.upsertFileReference(
        {
          tenantId,
          providerKey,
          storageProvider: upstreamProvider,
          storageKey: videoKey,
          // Without the video object at hand, keep the size and etag already recorded.
          ...(params.videoObject
            ? { size: params.videoObject.size ?? null, etag: params.videoObject.etag ?? null }
            : {}),
          referenceType: 'photo.asset.video',
          referenceId: item.id,
        },
        executor,
      )
    }
  }

  /**
   * Deletes what an upload flushed but never committed and cancels those intents. Objects that could
   * not be deleted keep their intents, so the sweeper deletes them later instead of losing track.
   */
  async rollback(
    executor: DrizzleDb,
    manager: TransactionalStorageManager,
    tenantId: string,
    target: StorageTarget,
  ): Promise<void> {
    const { deleted, failed } = await manager.rollbackUploads()
    if (failed.length > 0) {
      this.logger.error('Failed to delete files of an upload that did not commit; the upload sweeper will retry', {
        tenantId,
        providerKey: target.providerKey,
        keys: failed.map(entry => entry.key),
        errors: failed.map(entry => String(entry.error)),
      })
    }
    await this.outbox.clearUploadIntentsOn(executor, { tenantId, providerKey: target.providerKey }, deleted)
  }
}
