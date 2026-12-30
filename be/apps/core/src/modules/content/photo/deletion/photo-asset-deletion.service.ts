import type { photoAssets } from '@afilmory/db'
import { DATABASE_ONLY_PROVIDER, photoAssets as photoAssetsTable } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import type { DrizzleDb } from '@core/database/tokens'
import { ManagedStorageService } from '@core/modules/platform/managed-storage/managed-storage.service'
import { createLogger } from '@tsuki-hono/common'
import { and, eq, inArray } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { ManifestSyncService } from '../../manifest-sync/manifest-sync.service'
import type { PhotoChange } from '../../manifest-sync/manifest-sync.types'
import type { StorageTarget } from '../storage/photo-storage.service'
import { PhotoStorageService } from '../storage/photo-storage.service'
import { livePhotoVideoKey, thumbnailKeyFor } from '../storage/photo-storage-keys'
import { StorageDeletionQueue } from './storage-deletion.queue'
import type { StorageDeletionEntry } from './storage-deletion-outbox.service'
import { StorageDeletionOutboxService } from './storage-deletion-outbox.service'

type PhotoAssetRecord = typeof photoAssets.$inferSelect

export interface DeletePhotoRecordsInput {
  tenantId: string
  records: readonly PhotoAssetRecord[]
  /** Delete the photo's own files (original, live photo video). Always true for managed records. */
  deleteFromStorage: boolean
  reason: 'photo.delete' | 'sync.missing'
  /** Record manifest delete drafts in the same transaction (callers that report changes themselves pass false). */
  recordManifestChanges: boolean
}

/**
 * The one way photo rows are deleted. In a single transaction it deletes the rows, their managed
 * storage quota references and writes the objects to delete to the outbox; the outbox worker then
 * deletes them from the storage each record lives in, with retries. A crash, a storage outage or a
 * switch of storage provider can no longer leave files without a record or a record without files.
 */
@injectable()
export class PhotoAssetDeletionService {
  private readonly logger = createLogger('PhotoAssetDeletion')

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly photoStorageService: PhotoStorageService,
    private readonly managedStorageService: ManagedStorageService,
    private readonly outbox: StorageDeletionOutboxService,
    private readonly queue: StorageDeletionQueue,
    private readonly manifestSyncService: ManifestSyncService,
  ) {}

  async deleteRecords(input: DeletePhotoRecordsInput): Promise<PhotoChange[]> {
    const { tenantId, records } = input
    if (records.length === 0) {
      return []
    }

    const entries = await this.planDeletions(input)
    const referencedKeys = records.flatMap(record => [record.storageKey, livePhotoVideoKey(record.manifest) ?? ''])
    const photoIds = records.map(record => record.photoId)

    const { changes, entryIds } = await this.dbAccessor.get().transaction(async (tx) => {
      await tx.delete(photoAssetsTable).where(
        and(
          eq(photoAssetsTable.tenantId, tenantId),
          inArray(
            photoAssetsTable.id,
            records.map(record => record.id),
          ),
        ),
      )
      await this.managedStorageService.deletePhotoReferences(tx as unknown as DrizzleDb, tenantId, {
        storageKeys: referencedKeys,
        photoIds,
      })
      const entryIds = await this.outbox.enqueueOn(tx as unknown as DrizzleDb, entries)
      const changes = input.recordManifestChanges
        ? await this.manifestSyncService.recordDraftsOn(
            tx as unknown as DrizzleDb,
            tenantId,
            records.map(record => ({ operation: 'delete' as const, photoId: record.photoId, assetId: record.id })),
          )
        : []
      return { changes, entryIds }
    })

    if (changes.length > 0) {
      this.manifestSyncService.emitChanged(tenantId, changes)
    }
    await this.queue.enqueue(entryIds)
    await this.recordManagedUsage(tenantId, entries)
    return changes
  }

  private async planDeletions(input: DeletePhotoRecordsInput): Promise<StorageDeletionEntry[]> {
    const targets = new Map<string, StorageTarget | null>()
    const entries: StorageDeletionEntry[] = []

    for (const record of input.records) {
      const isDatabaseOnly = record.storageProvider === DATABASE_ONLY_PROVIDER
      const target = await this.resolveTarget(targets, input.tenantId, record.storageProvider)
      if (!target) {
        continue
      }

      const base = {
        tenantId: input.tenantId,
        storageProvider: target.storageProvider,
        providerKey: target.providerKey,
        photoId: record.photoId,
        reason: input.reason,
      }
      // Managed files are only reachable through their record, so they always go with it. The
      // tenant's own originals stay unless asked; database-only records have no original left.
      const ownsFiles = !isDatabaseOnly && (target.storageProvider === 'managed' || input.deleteFromStorage)
      if (ownsFiles) {
        entries.push({ ...base, objectKind: 'original', storageKey: record.storageKey })
        const videoKey = livePhotoVideoKey(record.manifest)
        if (videoKey) {
          entries.push({ ...base, objectKind: 'video', storageKey: videoKey })
        }
      }
      // The thumbnail is generated by the platform, keyed by the photo id, and dies with the record.
      entries.push({
        ...base,
        objectKind: 'thumbnail',
        storageKey: thumbnailKeyFor(target.storageConfig, record.photoId),
      })
    }

    return entries
  }

  private async resolveTarget(
    cache: Map<string, StorageTarget | null>,
    tenantId: string,
    storageProvider: string,
  ): Promise<StorageTarget | null> {
    if (cache.has(storageProvider)) {
      return cache.get(storageProvider) ?? null
    }

    let target: StorageTarget | null
    if (storageProvider === DATABASE_ONLY_PROVIDER) {
      // The original is gone, but the thumbnail was written to the storage in use; its key is the
      // photo id, unique in the tenant, so it cannot belong to another record.
      target = await this.photoStorageService.resolveCurrentStorageTarget(tenantId).catch(() => null)
    }
    else if (storageProvider === 'managed') {
      // Throws when managed storage is not configured: the rows stay until their files can go.
      target = await this.photoStorageService.resolveRecordStorageTarget(tenantId, storageProvider)
    }
    else {
      target = await this.photoStorageService.resolveRecordStorageTarget(tenantId, storageProvider).catch((error) => {
        this.logger.warn('Storage of deleted photos is no longer configured; their files are left in place', {
          tenantId,
          storageProvider,
          error,
        })
        return null
      })
    }

    cache.set(storageProvider, target)
    return target
  }

  private async recordManagedUsage(tenantId: string, entries: readonly StorageDeletionEntry[]): Promise<void> {
    const providerKeys = new Set(
      entries.filter(entry => entry.storageProvider === 'managed').map(entry => entry.providerKey),
    )
    for (const providerKey of providerKeys) {
      const usage = await this.managedStorageService.getUsageTotals(providerKey, tenantId)
      await this.managedStorageService.recordUsageSnapshot({
        tenantId,
        providerKey,
        operation: 'delete',
        totalBytes: usage.totalBytes,
        fileCount: usage.fileCount,
      })
    }
  }
}
