import type { photoAssets } from '@afilmory/db'
import { photoAssets as photoAssetsTable } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { PhotoAssetDeletionService } from '@core/modules/content/photo/deletion/photo-asset-deletion.service'
import { PhotoStorageService } from '@core/modules/content/photo/storage/photo-storage.service'
import { StorageClientFactory } from '@core/modules/content/photo/storage/storage-client.factory'
import { and, eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import type { DataSyncAction, SyncObjectSnapshot } from './data-sync.types'
import { ConflictResolutionStrategy } from './data-sync.types'

type PhotoAssetRecord = typeof photoAssets.$inferSelect

/**
 * Resolves a missing-in-storage conflict in favour of storage. The verdict came from an earlier
 * listing, so the record's own storage is checked again first: a file that is still there keeps its
 * record. A file that is gone takes the record with it through the deletion path, which also
 * removes its thumbnail, its quota references and, on managed storage, its live photo video.
 */
@injectable()
export class SyncMissingResolver {
  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly photoStorageService: PhotoStorageService,
    private readonly storageClientFactory: StorageClientFactory,
    private readonly photoAssetDeletionService: PhotoAssetDeletionService,
  ) {}

  async resolveByStorage(
    record: PhotoAssetRecord,
    recordSnapshot: SyncObjectSnapshot,
    dryRun: boolean,
    tenantId: string,
  ): Promise<DataSyncAction> {
    const base = {
      storageKey: record.storageKey,
      photoId: record.photoId,
      resolution: ConflictResolutionStrategy.PREFER_STORAGE,
      snapshots: { before: recordSnapshot },
      manifestBefore: record.manifest.data,
    }

    if (dryRun) {
      return {
        ...base,
        type: 'delete',
        applied: false,
        reason: 'Preview - would remove database record to match storage.',
        manifestAfter: null,
      }
    }

    const target = await this.photoStorageService.resolveRecordStorageTarget(tenantId, record.storageProvider)
    if (await this.storageClientFactory.create(target.storageConfig).exists(record.storageKey)) {
      const now = new Date().toISOString()
      await this.dbAccessor
        .get()
        .update(photoAssetsTable)
        .set({ syncStatus: 'synced', conflictReason: null, conflictPayload: null, syncedAt: now, updatedAt: now })
        .where(and(eq(photoAssetsTable.id, record.id), eq(photoAssetsTable.tenantId, tenantId)))
      return {
        ...base,
        type: 'noop',
        applied: true,
        reason: 'Storage object still exists; kept the record and cleared the conflict.',
        manifestAfter: record.manifest.data,
      }
    }

    // The user's own files stay on their storage; managed files always go with the record.
    await this.photoAssetDeletionService.deleteRecords({
      tenantId,
      records: [record],
      deleteFromStorage: false,
      reason: 'sync.missing',
      recordManifestChanges: false,
    })
    return {
      ...base,
      type: 'delete',
      applied: true,
      reason: 'Removed database record to align with storage.',
      manifestAfter: null,
    }
  }
}
