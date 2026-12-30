import { createHash } from 'node:crypto'
import path from 'node:path'

import type { BuilderConfig, PhotoManifestItem, StorageObject } from '@afilmory/builder'
import type { photoAssets } from '@afilmory/db'
import type { DrizzleDb } from '@core/database/tokens'
import {
  StorageDeletionOutboxService,
  UPLOAD_INTENT_GRACE_MS,
} from '@core/modules/content/photo/deletion/storage-deletion-outbox.service'
import type { StorageTarget } from '@core/modules/content/photo/storage/photo-storage.service'
import { managedProviderKeyOf, thumbnailKeyFor } from '@core/modules/content/photo/storage/photo-storage-keys'
import { ManagedStorageService } from '@core/modules/platform/managed-storage/managed-storage.service'
import { injectable } from 'tsyringe'

type PhotoAssetRecord = typeof photoAssets.$inferSelect

/**
 * Keeps sync imports and their storage side effects in step: the thumbnail the builder writes before
 * the row exists is covered by an upload intent, and the managed storage quota references are
 * written in the transaction that saves the row, which also cancels the intent.
 */
@injectable()
export class SyncImportRecorder {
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

  /** Schedules the deletion of the thumbnail about to be written, unless its row commits first. */
  async reserveThumbnail(executor: DrizzleDb, tenantId: string, target: StorageTarget, photoId: string): Promise<void> {
    await this.outbox.enqueueOn(
      executor,
      [
        {
          tenantId,
          storageProvider: target.storageProvider,
          providerKey: target.providerKey,
          objectKind: 'thumbnail',
          storageKey: thumbnailKeyFor(target.storageConfig, photoId),
          photoId,
          reason: 'upload.intent',
        },
      ],
      { delayMs: UPLOAD_INTENT_GRACE_MS },
    )
  }

  /** On the transaction that saved the row: cancels its thumbnail intent and records its quota references. */
  async commitOn(
    executor: DrizzleDb,
    params: {
      tenantId: string
      target: StorageTarget
      record: Pick<PhotoAssetRecord, 'storageKey' | 'size' | 'etag'>
      item: PhotoManifestItem
      videoObject?: StorageObject | null
    },
  ): Promise<void> {
    const { tenantId, target, item } = params
    await this.outbox.clearUploadIntentsOn(executor, { tenantId, providerKey: target.providerKey }, [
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
        etag: params.record.etag ?? null,
        referenceType: 'photo.asset',
        referenceId: item.id,
      },
      executor,
    )
    const videoKey = item.video?.type === 'live-photo' ? item.video.s3Key : null
    if (videoKey) {
      await this.managedStorageService.upsertFileReference(
        {
          tenantId,
          providerKey,
          storageProvider: upstreamProvider,
          storageKey: videoKey,
          size: params.videoObject?.size ?? null,
          etag: params.videoObject?.etag ?? null,
          referenceType: 'photo.asset.video',
          referenceId: item.id,
        },
        executor,
      )
    }
  }
}
