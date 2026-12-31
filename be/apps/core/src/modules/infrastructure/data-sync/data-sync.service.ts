import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'

import type { BuilderConfig, PhotoManifestItem, StorageConfig, StorageManager, StorageObject } from '@afilmory/builder'
import type { PhotoAssetConflictPayload, PhotoAssetConflictSnapshot, PhotoAssetManifest } from '@afilmory/db'
import { CURRENT_PHOTO_MANIFEST_VERSION, DATABASE_ONLY_PROVIDER, photoAssets, photoSyncRuns } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import type { DrizzleDb } from '@core/database/tokens'
import { BizException, ErrorCode } from '@core/errors'
import { ManifestSyncService } from '@core/modules/content/manifest-sync/manifest-sync.service'
import { PhotoBuilderService } from '@core/modules/content/photo/builder/photo-builder.service'
import { PhotoCommitRecorder } from '@core/modules/content/photo/storage/photo-commit-recorder'
import type { StorageTarget } from '@core/modules/content/photo/storage/photo-storage.service'
import { PhotoStorageService } from '@core/modules/content/photo/storage/photo-storage.service'
import { formatBytesToMb } from '@core/modules/content/photo/storage/storage.utils'
import { BillingPlanService } from '@core/modules/platform/billing/plan/billing-plan.service'
import type { QuotaReason } from '@core/modules/platform/billing/quota/billing-quota.error'
import { resolveLibraryItemLimit } from '@core/modules/platform/billing/quota/billing-quota.policy'
import { BILLING_USAGE_EVENT } from '@core/modules/platform/billing/usage/billing-usage.constants'
import { BillingUsageService } from '@core/modules/platform/billing/usage/billing-usage.service'
import { selectGalleryPushPreview } from '@core/modules/platform/push-notifications/gallery-push.payload'
import { GalleryPushQueue } from '@core/modules/platform/push-notifications/gallery-push.queue'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { createLogger } from '@tsuki-hono/common'
import { EventEmitterService } from '@tsuki-hono/event-emitter'
import { and, desc, eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import type {
  ConflictPayload,
  DataSyncAction,
  DataSyncConflict,
  DataSyncLogLevel,
  DataSyncOptions,
  DataSyncProgressEmitter,
  DataSyncProgressStage,
  DataSyncResult,
  DataSyncResultSummary,
  DataSyncRunRecord,
  DataSyncStageTotals,
  DataSyncStatus,
  ResolveConflictOptions,
  SyncObjectSnapshot,
} from './data-sync.types'
import { ConflictResolutionStrategy } from './data-sync.types'
import { findRecordsMissingInStorage } from './sync-missing-records'
import { SyncMissingResolver } from './sync-missing-resolver'

const UNIQUE_VIOLATION_CODE = '23505'
const UNIQUE_CONSTRAINT_PHOTO_ID = 'uq_photo_asset_tenant_photo_id'
const UNIQUE_CONSTRAINT_STORAGE_KEY = 'uq_photo_asset_tenant_storage_key'
const SYNC_RUN_HISTORY_LIMIT = 20

type PhotoAssetRecord = typeof photoAssets.$inferSelect
type PhotoAssetInsert = typeof photoAssets.$inferInsert

type ConflictCandidate = {
  record: PhotoAssetRecord
  storageObject: StorageObject
  storageSnapshot: SyncObjectSnapshot
  recordSnapshot: SyncObjectSnapshot
}

type StatusReconciliationEntry = {
  record: PhotoAssetRecord
  storageSnapshot: SyncObjectSnapshot
}

type PhotoSyncRunRow = typeof photoSyncRuns.$inferSelect

interface SyncPreparation {
  tenantId: string
  builder: ReturnType<PhotoBuilderService['createBuilder']>
  storageManager: StorageManager
  effectiveStorageConfig: StorageConfig
  builderConfig: BuilderConfig
  /** The storage being synced, as a target that names its provider id. */
  target: StorageTarget
  /** Photo ids held by a record or by an object imported earlier in this run. */
  claimedPhotoIds: Set<string>
  /** Set when records were not checked for missing files, and why. */
  missingCheckNote: string | null
  storageObjects: StorageObject[]
  records: PhotoAssetRecord[]
  storageByKey: Map<string, StorageObject>
  recordByKey: Map<string, PhotoAssetRecord>
  missingInDb: StorageObject[]
  orphanInDb: PhotoAssetRecord[]
  conflictCandidates: ConflictCandidate[]
  statusReconciliation: StatusReconciliationEntry[]
  db: ReturnType<DbAccessor['get']>
  livePhotoMap?: Map<string, StorageObject>
}

/** How many new photos the plan still has room for, and which quota runs out first. */
interface ImportBudget {
  remaining: number
  reason: Extract<QuotaReason, 'library_items' | 'monthly_process'>
}

@injectable()
export class DataSyncService {
  private readonly logger = createLogger('DataSyncService')
  constructor(
    private readonly eventEmitter: EventEmitterService,
    private readonly dbAccessor: DbAccessor,
    private readonly photoBuilderService: PhotoBuilderService,
    private readonly photoStorageService: PhotoStorageService,
    private readonly billingPlanService: BillingPlanService,
    private readonly billingUsageService: BillingUsageService,
    private readonly galleryPushQueue: GalleryPushQueue,
    private readonly manifestSyncService: ManifestSyncService,
    private readonly photoCommitRecorder: PhotoCommitRecorder,
    private readonly syncMissingResolver: SyncMissingResolver,
  ) {}

  private async emitManifestChanged(tenantId: string): Promise<void> {
    await this.eventEmitter.emit('photo.manifest.changed', { tenantId })
  }

  async runSync(options: DataSyncOptions, onProgress?: DataSyncProgressEmitter): Promise<DataSyncResult> {
    const tenant = requireTenantContext()
    const runStartedAt = new Date()
    const planQuota = await this.billingPlanService.getQuotaForTenant(tenant.tenant.id)
    const { builderConfig, storageConfig } = await this.resolveBuilderConfigForTenant(tenant.tenant.id)
    const syncLimits = {
      maxObjectBytes: this.convertMbToBytes(planQuota.maxSyncObjectSizeMb),
      libraryLimit: resolveLibraryItemLimit(planQuota.libraryItemLimit, storageConfig.provider === 'managed'),
    }
    const context = await this.prepareSyncContext(tenant.tenant.id, builderConfig, storageConfig)
    const importBudget = this.resolveImportBudget(
      syncLimits.libraryLimit === null ? null : syncLimits.libraryLimit - context.records.length,
      await this.billingPlanService.getRemainingPhotoProcessing(tenant.tenant.id),
    )
    const summary = this.createSummary(context)
    const actions: DataSyncAction[] = []
    const totals = this.buildStageTotals(context)

    await this.emitStart(onProgress, summary, totals, options)
    if (context.missingCheckNote) {
      await this.emitLog(onProgress, { level: 'warn', message: context.missingCheckNote, stage: 'orphan-in-db' })
    }

    await this.emitStageProgress(onProgress, {
      stage: 'missing-in-db',
      status: 'start',
      total: totals['missing-in-db'],
      processed: 0,
      summary,
    })
    const missingProcessed = await this.handleNewStorageObjects(context, summary, actions, options.dryRun, onProgress, {
      importBudget,
      maxObjectBytes: syncLimits.maxObjectBytes,
    })
    await this.emitStageProgress(onProgress, {
      stage: 'missing-in-db',
      status: 'complete',
      total: totals['missing-in-db'],
      processed: missingProcessed,
      summary,
    })

    await this.emitStageProgress(onProgress, {
      stage: 'orphan-in-db',
      status: 'start',
      total: totals['orphan-in-db'],
      processed: 0,
      summary,
    })
    const orphanProcessed = await this.handleOrphanRecords(context, summary, actions, options.dryRun, onProgress)
    await this.emitStageProgress(onProgress, {
      stage: 'orphan-in-db',
      status: 'complete',
      total: totals['orphan-in-db'],
      processed: orphanProcessed,
      summary,
    })

    await this.emitStageProgress(onProgress, {
      stage: 'metadata-conflicts',
      status: 'start',
      total: totals['metadata-conflicts'],
      processed: 0,
      summary,
    })
    const conflictProcessed = await this.handleMetadataConflicts(context, summary, actions, options.dryRun, onProgress)
    await this.emitStageProgress(onProgress, {
      stage: 'metadata-conflicts',
      status: 'complete',
      total: totals['metadata-conflicts'],
      processed: conflictProcessed,
      summary,
    })

    await this.emitStageProgress(onProgress, {
      stage: 'status-reconciliation',
      status: 'start',
      total: totals['status-reconciliation'],
      processed: 0,
      summary,
    })
    const reconciliationProcessed = await this.handleStatusReconciliation(
      context,
      summary,
      actions,
      options.dryRun,
      onProgress,
    )
    await this.emitStageProgress(onProgress, {
      stage: 'status-reconciliation',
      status: 'complete',
      total: totals['status-reconciliation'],
      processed: reconciliationProcessed,
      summary,
    })

    const result: DataSyncResult = {
      summary,
      actions,
    }

    await this.emitComplete(onProgress, result)

    if (!options.dryRun) {
      const mutated = actions.some(action => action.applied)
      if (mutated) {
        await this.manifestSyncService.recordAppliedActions(tenant.tenant.id, actions)
      }
      const inserted = actions.filter(action => action.type === 'insert' && action.applied)
      if (inserted.length > 0) {
        // Synced photos draw on the same monthly allowance as uploads; without this, re-running sync resets it.
        await this.billingUsageService.recordEvent({
          eventType: BILLING_USAGE_EVENT.PHOTO_ASSET_CREATED,
          quantity: inserted.length,
          metadata: { count: inserted.length, uploadSource: 'data-sync' },
        })
        await this.galleryPushQueue
          .enqueueGalleryPublished(
            tenant.tenant.id,
            inserted.length,
            selectGalleryPushPreview(
              inserted.map(action => ({
                photoId: action.photoId,
                thumbnailUrl: action.manifestAfter?.thumbnailUrl,
              })),
            ),
          )
          .catch((error) => {
            this.logger.error('Failed to queue gallery update notifications', error)
          })
      }
    }

    await this.recordSyncRun(tenant.tenant.id, {
      dryRun: options.dryRun,
      summary: { ...summary },
      actionsCount: actions.length,
      startedAt: runStartedAt,
      completedAt: new Date(),
    })

    if (!options.dryRun) {
      await this.billingUsageService.recordEvent({
        eventType: BILLING_USAGE_EVENT.DATA_SYNC_COMPLETED,
        metadata: {
          summary: { ...summary },
          actionsCount: actions.length,
        },
      })
    }

    return result
  }

  async getStatus(): Promise<DataSyncStatus> {
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()

    const [record] = await db
      .select()
      .from(photoSyncRuns)
      .where(eq(photoSyncRuns.tenantId, tenant.tenant.id))
      .orderBy(desc(photoSyncRuns.completedAt))
      .limit(1)

    return {
      lastRun: record ? this.mapSyncRunRecord(record) : null,
    }
  }

  /** The workspace's latest import runs (dry and live), newest first. */
  async listRuns(): Promise<DataSyncRunRecord[]> {
    const tenant = requireTenantContext()
    const records = await this.dbAccessor
      .get()
      .select()
      .from(photoSyncRuns)
      // Import history only: previews (dry runs) would crowd real imports out of the limit.
      .where(and(eq(photoSyncRuns.tenantId, tenant.tenant.id), eq(photoSyncRuns.dryRun, false)))
      .orderBy(desc(photoSyncRuns.completedAt), desc(photoSyncRuns.id))
      .limit(SYNC_RUN_HISTORY_LIMIT)

    return records.map(record => this.mapSyncRunRecord(record))
  }

  async listConflicts(): Promise<DataSyncConflict[]> {
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()

    const records = await db
      .select()
      .from(photoAssets)
      .where(and(eq(photoAssets.tenantId, tenant.tenant.id), eq(photoAssets.syncStatus, 'conflict')))

    return records.map(record => this.mapRecordToConflict(record))
  }

  async resolveConflict(id: string, options: ResolveConflictOptions): Promise<DataSyncAction> {
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()

    const [record] = await db
      .select()
      .from(photoAssets)
      .where(and(eq(photoAssets.id, id), eq(photoAssets.tenantId, tenant.tenant.id)))
      .limit(1)

    if (!record) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: 'Conflict record not found.' })
    }

    if (record.syncStatus !== 'conflict') {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: 'Target record is not in conflict state.' })
    }

    const { conflictPayload } = record
    if (!conflictPayload) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: 'Missing conflict payload on record.' })
    }

    const dryRun = options.dryRun ?? false

    if (options.strategy === ConflictResolutionStrategy.PREFER_STORAGE) {
      const action
        = conflictPayload.type === 'missing-in-storage'
          ? await this.syncMissingResolver.resolveByStorage(
              record,
              this.createRecordSnapshot(record),
              dryRun,
              tenant.tenant.id,
            )
          : await this.resolveByStorage(record, conflictPayload, dryRun, tenant.tenant.id, db)
      if (!dryRun && action.applied) {
        await this.manifestSyncService.recordAppliedActions(tenant.tenant.id, [action])
      }
      return action
    }

    const action = await this.resolveByDatabase(record, conflictPayload, dryRun, tenant.tenant.id, db)
    if (!dryRun && action.applied) {
      await this.manifestSyncService.recordAppliedActions(tenant.tenant.id, [action])
    }
    return action
  }

  private async recordSyncRun(
    tenantId: string,
    payload: {
      dryRun: boolean
      summary: DataSyncResultSummary
      actionsCount: number
      startedAt: Date
      completedAt: Date
    },
  ): Promise<void> {
    const db = this.dbAccessor.get()
    const record: typeof photoSyncRuns.$inferInsert = {
      tenantId,
      dryRun: payload.dryRun,
      summary: payload.summary,
      actionsCount: payload.actionsCount,
      startedAt: payload.startedAt.toISOString(),
      completedAt: payload.completedAt.toISOString(),
    }

    await db.insert(photoSyncRuns).values(record)
  }

  private mapSyncRunRecord(record: PhotoSyncRunRow): DataSyncRunRecord {
    return {
      id: record.id,
      dryRun: record.dryRun,
      summary: record.summary,
      actionsCount: record.actionsCount,
      startedAt: record.startedAt,
      completedAt: record.completedAt,
    }
  }

  private async prepareSyncContext(
    tenantId: string,
    builderConfig: BuilderConfig,
    storageConfig: StorageConfig,
  ): Promise<SyncPreparation> {
    const builder = this.photoBuilderService.createBuilder(builderConfig)
    const effectiveStorageConfig = storageConfig

    this.logger.verbose('effectiveStorageConfig', effectiveStorageConfig)
    this.photoBuilderService.applyStorageConfig(builder, storageConfig)
    // Ensure plugin hooks (like thumbnail storage exclude filters) run before listing objects
    await builder.ensurePluginsReady()

    const storageManager = builder.getStorageManager()
    const storageObjects = await storageManager.listImages()
    const db = this.dbAccessor.get()
    const records = await db.select().from(photoAssets).where(eq(photoAssets.tenantId, tenantId))
    const target = await this.photoStorageService.resolveCurrentStorageTarget(tenantId)

    const storageByKey = new Map(storageObjects.map(object => [object.key, object]))
    const recordByKey = new Map(records.map(record => [record.storageKey, record]))

    const missingInDb = storageObjects.filter(object => !recordByKey.has(object.key))
    const { missing: orphanInDb, skippedReason } = await findRecordsMissingInStorage({
      records,
      listedKeys: new Set(storageByKey.keys()),
      storageConfig: effectiveStorageConfig,
      storageManager,
    })

    const conflictCandidates: ConflictCandidate[] = []
    const statusReconciliation: StatusReconciliationEntry[] = []

    for (const [storageKey, record] of recordByKey) {
      const storageObject = storageByKey.get(storageKey)
      // Only records of the storage being listed can be compared with its objects.
      if (!storageObject || record.storageProvider !== effectiveStorageConfig.provider) {
        continue
      }

      const storageSnapshot = this.createStorageSnapshot(storageObject)
      const recordSnapshot = this.createRecordSnapshot(record)

      if (storageSnapshot.metadataHash !== recordSnapshot.metadataHash) {
        conflictCandidates.push({ record, storageObject, storageSnapshot, recordSnapshot })
        continue
      }

      if (record.syncStatus !== 'synced') {
        statusReconciliation.push({ record, storageSnapshot })
      }
    }

    return {
      tenantId,
      builder,
      storageManager,
      effectiveStorageConfig,
      builderConfig,
      target,
      claimedPhotoIds: new Set(records.map(record => record.photoId)),
      missingCheckNote: skippedReason,
      storageObjects,
      records,
      storageByKey,
      recordByKey,
      missingInDb,
      orphanInDb,
      conflictCandidates,
      statusReconciliation,
      db,
    }
  }

  private async resolveBuilderConfigForTenant(
    tenantId: string,
  ): Promise<{ builderConfig: BuilderConfig, storageConfig: StorageConfig }> {
    return await this.photoStorageService.resolveConfigForTenant(tenantId)
  }

  private createSummary(context: SyncPreparation): DataSyncResult['summary'] {
    return {
      storageObjects: context.storageObjects.length,
      databaseRecords: context.records.length,
      inserted: 0,
      updated: 0,
      deleted: 0,
      conflicts: 0,
      skipped: 0,
      errors: 0,
    }
  }

  private async handleNewStorageObjects(
    context: SyncPreparation,
    summary: DataSyncResult['summary'],
    actions: DataSyncAction[],
    dryRun: boolean,
    onProgress: DataSyncProgressEmitter | undefined,
    limits: { importBudget: ImportBudget | null, maxObjectBytes: number | null },
  ): Promise<number> {
    const total = context.missingInDb.length
    if (total === 0) {
      return 0
    }

    const livePhotoMap = await this.ensureLivePhotoMap(context, dryRun)
    const { db, tenantId, effectiveStorageConfig, builder } = context
    let processed = 0

    for (const storageObject of context.missingInDb) {
      processed += 1
      const storageSnapshot = this.createStorageSnapshot(storageObject)

      const skip = this.resolveQuotaSkip(storageSnapshot.size, summary.inserted, limits)
      if (skip) {
        summary.skipped += 1
        const action: DataSyncAction = {
          type: 'noop',
          storageKey: storageObject.key,
          photoId: null,
          applied: false,
          reason: skip.reason,
          quotaReason: skip.quotaReason,
          snapshots: {
            after: storageSnapshot,
          },
          manifestAfter: null,
        }
        actions.push(action)
        await this.emitActionProgress(onProgress, {
          stage: 'missing-in-db',
          index: processed,
          total,
          action,
          summary,
        })
        continue
      }

      if (dryRun) {
        summary.inserted += 1
        const action: DataSyncAction = {
          type: 'insert',
          storageKey: storageObject.key,
          photoId: null,
          applied: false,
          reason: 'Preview - new storage object would be imported.',
          snapshots: {
            after: storageSnapshot,
          },
          manifestAfter: null,
        }
        actions.push(action)
        await this.emitActionProgress(onProgress, {
          stage: 'missing-in-db',
          index: processed,
          total,
          action,
          summary,
        })
        continue
      }

      // Processing writes the thumbnail at the photo id's key, so a clash must be caught before it:
      // otherwise the incoming object overwrites the thumbnail of the photo that already has the id.
      const expectedPhotoId = this.photoCommitRecorder.predictPhotoId(storageObject.key, context.builderConfig)
      if (context.claimedPhotoIds.has(expectedPhotoId)) {
        await this.handlePhotoIdConflictDuringInsert(context, summary, actions, {
          storageObject,
          storageSnapshot,
          photoId: expectedPhotoId,
          manifestItem: null,
          index: processed,
          total,
          onProgress,
        })
        continue
      }
      await this.photoCommitRecorder.reserveThumbnail(db as DrizzleDb, tenantId, context.target, expectedPhotoId)

      const result = await this.safeProcessStorageObject(storageObject, builder, {
        livePhotoMap,
        progress: {
          emitter: onProgress,
          stage: 'missing-in-db',
        },
      })

      if (!result?.item) {
        summary.errors += 1
        const action: DataSyncAction = {
          type: 'error',
          storageKey: storageObject.key,
          photoId: null,
          applied: false,
          reason: 'Failed to generate manifest for new storage object.',
          snapshots: {
            after: storageSnapshot,
          },
          manifestAfter: null,
        }
        actions.push(action)
        await this.emitActionProgress(onProgress, {
          stage: 'missing-in-db',
          index: processed,
          total,
          action,
          summary,
        })
        continue
      }

      const manifestPayload = this.createManifestPayload(result.item)
      const { metadataHash } = storageSnapshot
      const now = this.nowIso()
      const importedItem = result.item
      try {
        await db.transaction(async (tx) => {
          await tx
            .insert(photoAssets)
            .values(
              this.buildInsertPayload({
                tenantId,
                storageObject,
                manifest: manifestPayload,
                metadataHash,
                storageProvider: effectiveStorageConfig.provider,
                photoId: importedItem.id,
                syncedAt: now,
              }),
            )
            .onConflictDoUpdate({
              target: [photoAssets.tenantId, photoAssets.storageKey],
              set: {
                photoId: importedItem.id,
                storageProvider: effectiveStorageConfig.provider,
                size: storageSnapshot.size,
                etag: storageSnapshot.etag,
                lastModified: storageSnapshot.lastModified,
                metadataHash,
                manifestVersion: CURRENT_PHOTO_MANIFEST_VERSION,
                manifest: manifestPayload,
                syncStatus: 'synced',
                conflictReason: null,
                conflictPayload: null,
                syncedAt: now,
                updatedAt: now,
              },
            })
          await this.photoCommitRecorder.commitOn(tx as unknown as DrizzleDb, {
            tenantId,
            target: context.target,
            record: { storageKey: storageObject.key, size: storageSnapshot.size, etag: storageSnapshot.etag },
            item: importedItem,
            videoObject: livePhotoMap?.get(storageObject.key) ?? null,
          })
        })
        context.claimedPhotoIds.add(importedItem.id)

        summary.inserted += 1
        const action: DataSyncAction = {
          type: 'insert',
          storageKey: storageObject.key,
          photoId: result.item.id,
          applied: true,
          snapshots: {
            after: storageSnapshot,
          },
          manifestAfter: result.item,
        }
        actions.push(action)
        await this.emitActionProgress(onProgress, {
          stage: 'missing-in-db',
          index: processed,
          total,
          action,
          summary,
        })
      }
      catch (error) {
        const constraintError = this.extractConstraintViolation(error)
        if (constraintError && this.isUniqueConstraintViolation(constraintError)) {
          if (this.isPhotoIdConstraintViolation(constraintError)) {
            await this.handlePhotoIdConflictDuringInsert(context, summary, actions, {
              storageObject,
              storageSnapshot,
              photoId: result.item.id,
              manifestItem: result.item,
              index: processed,
              total,
              onProgress,
            })
            continue
          }

          if (this.isStorageKeyConstraintViolation(constraintError)) {
            await this.handleStorageKeyConflictDuringInsert(context, summary, actions, {
              storageObject,
              storageSnapshot,
              manifestItem: result.item,
              index: processed,
              total,
              onProgress,
            })
            continue
          }
        }

        throw error
      }
    }

    return processed
  }

  private async handlePhotoIdConflictDuringInsert(
    context: SyncPreparation,
    summary: DataSyncResult['summary'],
    actions: DataSyncAction[],
    payload: {
      storageObject: StorageObject
      storageSnapshot: SyncObjectSnapshot
      photoId: string
      /** Null when the clash was caught before processing the object. */
      manifestItem: PhotoManifestItem | null
      index: number
      total: number
      onProgress?: DataSyncProgressEmitter
    },
  ): Promise<void> {
    const { db, tenantId } = context

    const [existingRecord] = await db
      .select()
      .from(photoAssets)
      .where(and(eq(photoAssets.tenantId, tenantId), eq(photoAssets.photoId, payload.photoId)))
      .limit(1)

    if (!existingRecord) {
      this.logger.error('Detected photoId unique constraint violation but no existing record found. Skipping import.', {
        tenantId,
        photoId: payload.photoId,
        storageKey: payload.storageObject.key,
      })

      summary.skipped += 1
      const action: DataSyncAction = {
        type: 'conflict',
        storageKey: payload.storageObject.key,
        photoId: payload.photoId,
        applied: false,
        reason: 'Photo ID conflict detected but existing record could not be loaded.',
        conflictId: null,
        conflictPayload: null,
        snapshots: {
          after: payload.storageSnapshot,
        },
        manifestAfter: payload.manifestItem,
      }
      actions.push(action)
      await this.emitActionProgress(payload.onProgress, {
        stage: 'missing-in-db',
        index: payload.index,
        total: payload.total,
        action,
        summary,
      })
      return
    }

    summary.conflicts += 1
    const now = this.nowIso()
    const conflictPayload = this.createConflictPayload('photo-id-conflict', {
      storageSnapshot: payload.storageSnapshot,
      recordSnapshot: this.createRecordSnapshot(existingRecord),
      incomingStorageKey: payload.storageObject.key,
    })
    const conflictPayloadResponse = this.mapConflictPayloadToResponse(conflictPayload)

    await db
      .update(photoAssets)
      .set({
        syncStatus: 'conflict',
        conflictReason: 'Photo ID already exists for this tenant.',
        conflictPayload,
        syncedAt: now,
        updatedAt: now,
      })
      .where(and(eq(photoAssets.id, existingRecord.id), eq(photoAssets.tenantId, tenantId)))

    const action: DataSyncAction = {
      type: 'conflict',
      storageKey: payload.storageObject.key,
      photoId: payload.photoId,
      applied: true,
      reason: 'Photo ID already exists for this tenant.',
      conflictId: existingRecord.id,
      conflictPayload: conflictPayloadResponse,
      snapshots: {
        before: this.createRecordSnapshot(existingRecord),
        after: payload.storageSnapshot,
      },
      manifestBefore: existingRecord.manifest.data,
      manifestAfter: payload.manifestItem,
    }
    actions.push(action)
    await this.emitActionProgress(payload.onProgress, {
      stage: 'missing-in-db',
      index: payload.index,
      total: payload.total,
      action,
      summary,
    })
  }

  private async handleStorageKeyConflictDuringInsert(
    context: SyncPreparation,
    summary: DataSyncResult['summary'],
    actions: DataSyncAction[],
    payload: {
      storageObject: StorageObject
      storageSnapshot: SyncObjectSnapshot
      manifestItem: PhotoManifestItem
      index: number
      total: number
      onProgress?: DataSyncProgressEmitter
    },
  ): Promise<void> {
    const { db, tenantId, recordByKey } = context

    const existingRecord = recordByKey.get(payload.storageObject.key)

    if (!existingRecord) {
      this.logger.error('Detected storage key unique constraint violation but no record found. Marking as skipped.', {
        tenantId,
        storageKey: payload.storageObject.key,
      })

      summary.skipped += 1
      const action: DataSyncAction = {
        type: 'conflict',
        storageKey: payload.storageObject.key,
        photoId: payload.manifestItem.id,
        applied: false,
        reason: 'Storage key conflict detected but existing record could not be loaded.',
        conflictId: null,
        conflictPayload: null,
        snapshots: {
          after: payload.storageSnapshot,
        },
        manifestAfter: payload.manifestItem,
      }
      actions.push(action)
      await this.emitActionProgress(payload.onProgress, {
        stage: 'missing-in-db',
        index: payload.index,
        total: payload.total,
        action,
        summary,
      })
      return
    }

    summary.conflicts += 1
    const now = this.nowIso()
    const conflictPayload = this.createConflictPayload('metadata-mismatch', {
      storageSnapshot: payload.storageSnapshot,
      recordSnapshot: this.createRecordSnapshot(existingRecord),
    })
    const conflictPayloadResponse = this.mapConflictPayloadToResponse(conflictPayload)

    await db
      .update(photoAssets)
      .set({
        syncStatus: 'conflict',
        conflictReason: 'Storage key already exists for this tenant.',
        conflictPayload,
        syncedAt: now,
        updatedAt: now,
      })
      .where(and(eq(photoAssets.id, existingRecord.id), eq(photoAssets.tenantId, tenantId)))

    const action: DataSyncAction = {
      type: 'conflict',
      storageKey: payload.storageObject.key,
      photoId: payload.manifestItem.id,
      applied: true,
      reason: 'Storage key already exists for this tenant.',
      conflictId: existingRecord.id,
      conflictPayload: conflictPayloadResponse,
      snapshots: {
        before: this.createRecordSnapshot(existingRecord),
        after: payload.storageSnapshot,
      },
      manifestBefore: existingRecord.manifest.data,
      manifestAfter: payload.manifestItem,
    }
    actions.push(action)
    await this.emitActionProgress(payload.onProgress, {
      stage: 'missing-in-db',
      index: payload.index,
      total: payload.total,
      action,
      summary,
    })
  }

  private async handleOrphanRecords(
    context: SyncPreparation,
    summary: DataSyncResult['summary'],
    actions: DataSyncAction[],
    dryRun: boolean,
    onProgress?: DataSyncProgressEmitter,
  ): Promise<number> {
    const total = context.orphanInDb.length
    if (total === 0) {
      return 0
    }

    const { db, tenantId } = context
    let processed = 0

    for (const record of context.orphanInDb) {
      processed += 1
      const recordSnapshot = this.createRecordSnapshot(record)
      summary.conflicts += 1

      const conflictPayload = this.createConflictPayload('missing-in-storage', {
        recordSnapshot,
      })
      const conflictPayloadResponse = this.mapConflictPayloadToResponse(conflictPayload)

      if (!dryRun) {
        const now = this.nowIso()
        await db
          .update(photoAssets)
          .set({
            syncStatus: 'conflict',
            conflictReason: 'Storage object missing in provider.',
            conflictPayload,
            syncedAt: now,
            updatedAt: now,
          })
          .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
      }

      const action: DataSyncAction = {
        type: 'conflict',
        storageKey: record.storageKey,
        photoId: record.photoId,
        applied: !dryRun,
        reason: 'Storage object missing in provider.',
        conflictId: record.id,
        conflictPayload: conflictPayloadResponse,
        snapshots: {
          before: recordSnapshot,
        },
        manifestBefore: record.manifest.data,
        manifestAfter: null,
      }
      actions.push(action)
      await this.emitActionProgress(onProgress, {
        stage: 'orphan-in-db',
        index: processed,
        total,
        action,
        summary,
      })
    }

    return processed
  }

  private async handleMetadataConflicts(
    context: SyncPreparation,
    summary: DataSyncResult['summary'],
    actions: DataSyncAction[],
    dryRun: boolean,
    onProgress?: DataSyncProgressEmitter,
  ): Promise<number> {
    const total = context.conflictCandidates.length
    if (total === 0) {
      return 0
    }

    const { db, tenantId } = context
    let processed = 0

    for (const candidate of context.conflictCandidates) {
      processed += 1
      const { record, storageObject, storageSnapshot, recordSnapshot } = candidate

      const resolvedWithDigest = await this.tryResolveMetadataMismatchWithDigest({
        context,
        candidate,
        dryRun,
        summary,
        actions,
        onProgress,
        index: processed,
        total,
      })
      if (resolvedWithDigest) {
        continue
      }

      summary.conflicts += 1

      const conflictPayload = this.createConflictPayload('metadata-mismatch', {
        storageSnapshot,
        recordSnapshot,
      })
      const conflictPayloadResponse = this.mapConflictPayloadToResponse(conflictPayload)

      if (!dryRun) {
        const now = this.nowIso()
        await db
          .update(photoAssets)
          .set({
            syncStatus: 'conflict',
            conflictReason: 'Storage metadata differs from database manifest.',
            conflictPayload,
            syncedAt: now,
            updatedAt: now,
          })
          .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
      }

      const action: DataSyncAction = {
        type: 'conflict',
        storageKey: storageObject.key,
        photoId: record.photoId,
        applied: !dryRun,
        reason: 'Storage metadata differs from database manifest.',
        conflictId: record.id,
        conflictPayload: conflictPayloadResponse,
        snapshots: {
          before: recordSnapshot,
          after: storageSnapshot,
        },
        manifestBefore: record.manifest.data,
        manifestAfter: null,
      }
      actions.push(action)
      await this.emitActionProgress(onProgress, {
        stage: 'metadata-conflicts',
        index: processed,
        total,
        action,
        summary,
      })
    }

    return processed
  }

  private async tryResolveMetadataMismatchWithDigest(params: {
    context: SyncPreparation
    candidate: ConflictCandidate
    dryRun: boolean
    summary: DataSyncResult['summary']
    actions: DataSyncAction[]
    onProgress?: DataSyncProgressEmitter
    index: number
    total: number
  }): Promise<boolean> {
    const { context, candidate, dryRun, summary, actions, onProgress, index, total } = params
    const digest = candidate.record.manifest?.data?.digest
    if (!digest) {
      return false
    }

    let buffer: Buffer | null = null
    try {
      buffer = await context.storageManager.getFile(candidate.storageObject.key)
    }
    catch (error) {
      this.logger.warn('Failed to download object for digest comparison', {
        key: candidate.storageObject.key,
        error,
      })
      return false
    }
    if (!buffer) {
      return false
    }

    const computedDigest = createHash('sha256').update(buffer).digest('hex')
    if (computedDigest !== digest) {
      return false
    }

    if (!dryRun) {
      const now = this.nowIso()
      await context.db
        .update(photoAssets)
        .set({
          syncStatus: 'synced',
          conflictReason: null,
          conflictPayload: null,
          size: candidate.storageSnapshot.size ?? null,
          etag: candidate.storageSnapshot.etag ?? null,
          lastModified: candidate.storageSnapshot.lastModified ?? null,
          metadataHash: candidate.storageSnapshot.metadataHash,
          syncedAt: now,
          updatedAt: now,
        })
        .where(and(eq(photoAssets.id, candidate.record.id), eq(photoAssets.tenantId, context.tenantId)))
    }

    summary.updated += 1
    const action: DataSyncAction = {
      type: 'update',
      storageKey: candidate.storageObject.key,
      photoId: candidate.record.photoId,
      applied: !dryRun,
      reason: 'Storage metadata refreshed (content digest matched)',
      snapshots: {
        before: candidate.recordSnapshot,
        after: candidate.storageSnapshot,
      },
      manifestBefore: candidate.record.manifest.data,
      manifestAfter: candidate.record.manifest.data,
    }
    actions.push(action)
    await this.emitActionProgress(onProgress, {
      stage: 'metadata-conflicts',
      index,
      total,
      action,
      summary,
    })
    return true
  }

  private async handleStatusReconciliation(
    context: SyncPreparation,
    summary: DataSyncResult['summary'],
    actions: DataSyncAction[],
    dryRun: boolean,
    onProgress?: DataSyncProgressEmitter,
  ): Promise<number> {
    const total = context.statusReconciliation.length
    if (total === 0) {
      return 0
    }

    const { db, tenantId } = context
    let processed = 0

    for (const entry of context.statusReconciliation) {
      processed += 1
      const { record, storageSnapshot } = entry
      summary.updated += 1

      if (!dryRun) {
        const now = this.nowIso()
        await db
          .update(photoAssets)
          .set({
            size: storageSnapshot.size,
            etag: storageSnapshot.etag,
            lastModified: storageSnapshot.lastModified,
            metadataHash: storageSnapshot.metadataHash,
            syncStatus: 'synced',
            conflictReason: null,
            conflictPayload: null,
            syncedAt: now,
            updatedAt: now,
          })
          .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
      }

      const action: DataSyncAction = {
        type: 'update',
        storageKey: record.storageKey,
        photoId: record.photoId,
        applied: !dryRun,
        reason: 'Marked as synced to reflect matching metadata.',
        snapshots: {
          before: this.createRecordSnapshot(record),
          after: storageSnapshot,
        },
        manifestBefore: record.manifest.data,
        manifestAfter: record.manifest.data,
      }
      actions.push(action)
      await this.emitActionProgress(onProgress, {
        stage: 'status-reconciliation',
        index: processed,
        total,
        action,
        summary,
      })
    }

    return processed
  }

  private async emitStart(
    emitter: DataSyncProgressEmitter | undefined,
    summary: DataSyncResult['summary'],
    totals: DataSyncStageTotals,
    options: DataSyncOptions,
  ): Promise<void> {
    if (!emitter) {
      return
    }

    await emitter({
      type: 'start',
      payload: {
        summary: this.cloneSummary(summary),
        totals,
        options: { dryRun: options.dryRun },
      },
    })
  }

  private async emitStageProgress(
    emitter: DataSyncProgressEmitter | undefined,
    payload: {
      stage: DataSyncProgressStage
      status: 'start' | 'complete'
      processed: number
      total: number
      summary: DataSyncResult['summary']
    },
  ): Promise<void> {
    if (!emitter) {
      return
    }

    await emitter({
      type: 'stage',
      payload: {
        stage: payload.stage,
        status: payload.status,
        processed: payload.processed,
        total: payload.total,
        summary: this.cloneSummary(payload.summary),
      },
    })
  }

  private async emitActionProgress(
    emitter: DataSyncProgressEmitter | undefined,
    payload: {
      stage: DataSyncProgressStage
      index: number
      total: number
      action: DataSyncAction
      summary: DataSyncResult['summary']
    },
  ): Promise<void> {
    if (!emitter) {
      return
    }

    await emitter({
      type: 'action',
      payload: {
        stage: payload.stage,
        index: payload.index,
        total: payload.total,
        action: this.cloneAction(payload.action),
        summary: this.cloneSummary(payload.summary),
      },
    })
  }

  private async emitLog(
    emitter: DataSyncProgressEmitter | undefined,
    payload: {
      level: DataSyncLogLevel
      message: string
      stage?: DataSyncProgressStage | null
      storageKey?: string
      details?: Record<string, unknown> | null
    },
  ): Promise<void> {
    if (!emitter) {
      return
    }

    await emitter({
      type: 'log',
      payload: {
        level: payload.level,
        message: payload.message,
        stage: payload.stage ?? null,
        storageKey: payload.storageKey,
        details: payload.details ?? null,
        timestamp: new Date().toISOString(),
      },
    })
  }

  private async emitComplete(emitter: DataSyncProgressEmitter | undefined, result: DataSyncResult): Promise<void> {
    if (!emitter) {
      return
    }

    await emitter({
      type: 'complete',
      payload: {
        summary: this.cloneSummary(result.summary),
        actions: result.actions.map(action => this.cloneAction(action)),
      },
    })
  }

  private cloneSummary(summary: DataSyncResult['summary']): DataSyncResultSummary {
    return { ...summary }
  }

  private cloneAction(action: DataSyncAction): DataSyncAction {
    const structuredCloneFn = (globalThis as { structuredClone?: <T>(value: T) => T }).structuredClone

    if (!structuredCloneFn) {
      throw new Error('structuredClone is not available in the current runtime environment.')
    }

    return structuredCloneFn(action) as DataSyncAction
  }

  private buildStageTotals(context: SyncPreparation): DataSyncStageTotals {
    return {
      'missing-in-db': context.missingInDb.length,
      'orphan-in-db': context.orphanInDb.length,
      'metadata-conflicts': context.conflictCandidates.length,
      'status-reconciliation': context.statusReconciliation.length,
    }
  }

  private async ensureLivePhotoMap(
    context: SyncPreparation,
    dryRun: boolean,
  ): Promise<Map<string, StorageObject> | undefined> {
    if (dryRun || context.missingInDb.length === 0) {
      return undefined
    }

    if (context.livePhotoMap) {
      return context.livePhotoMap
    }

    const allObjects = await context.storageManager.listAllFiles()
    context.livePhotoMap = await context.storageManager.detectLivePhotos(allObjects)
    return context.livePhotoMap
  }

  private buildInsertPayload(payload: {
    tenantId: string
    storageProvider: string
    storageObject: StorageObject
    manifest: PhotoAssetManifest
    metadataHash: string | null
    photoId: string
    syncedAt: string
  }): PhotoAssetInsert {
    const snapshot = this.createStorageSnapshot(payload.storageObject)
    const now = this.nowIso()
    return {
      tenantId: payload.tenantId,
      photoId: payload.photoId,
      storageKey: payload.storageObject.key,
      storageProvider: payload.storageProvider,
      size: snapshot.size,
      etag: snapshot.etag,
      lastModified: snapshot.lastModified,
      metadataHash: payload.metadataHash,
      manifestVersion: CURRENT_PHOTO_MANIFEST_VERSION,
      manifest: payload.manifest,
      syncStatus: 'synced',
      conflictReason: null,
      conflictPayload: null,
      syncedAt: payload.syncedAt,
      createdAt: now,
      updatedAt: now,
    }
  }

  private async safeProcessStorageObject(
    storageObject: StorageObject,
    builder: ReturnType<PhotoBuilderService['createBuilder']>,
    options: {
      existing?: PhotoManifestItem | null
      livePhotoMap?: Map<string, StorageObject>
      progress?: {
        emitter?: DataSyncProgressEmitter
        stage?: DataSyncProgressStage | null
      }
    },
  ) {
    const progressContext = options.progress
    const stage = progressContext?.stage ?? null
    const emitter = progressContext?.emitter

    await this.emitLog(emitter, {
      level: 'info',
      message: '开始生成 manifest',
      stage,
      storageKey: storageObject.key,
      details: {
        hasExistingManifest: Boolean(options.existing),
        hasLivePhotoMap: Boolean(options.livePhotoMap),
      },
    })

    try {
      const result = await this.photoBuilderService.processPhotoFromStorageObject(storageObject, {
        existingItem: options.existing ?? undefined,
        livePhotoMap: options.livePhotoMap,
        processorOptions: {
          isForceMode: true,
          isForceManifest: true,
        },
        builder,
      })

      if (result?.item) {
        await this.emitLog(emitter, {
          level: 'success',
          message: '生成 manifest 成功',
          stage,
          storageKey: storageObject.key,
          details: {
            photoId: result.item.id,
            resultType: result.type ?? null,
          },
        })
      }
      else {
        await this.emitLog(emitter, {
          level: 'warn',
          message: '生成 manifest 未返回照片数据',
          stage,
          storageKey: storageObject.key,
          details: {
            resultType: result?.type ?? null,
          },
        })
      }

      return result
    }
    catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error'
      await this.emitLog(emitter, {
        level: 'error',
        message: '生成 manifest 失败',
        stage,
        storageKey: storageObject.key,
        details: {
          error: message,
        },
      })
      this.logger.error('Failed to process storage object', err)
      return null
    }
  }

  private createStorageSnapshot(object: StorageObject): SyncObjectSnapshot {
    const lastModified = this.toIso(object.lastModified)
    const metadataHash = this.computeMetadataHash({
      size: object.size ?? null,
      etag: object.etag ?? null,
      lastModified,
    })

    return {
      size: object.size ?? null,
      etag: object.etag ?? null,
      lastModified,
      metadataHash,
    }
  }

  private createRecordSnapshot(record: PhotoAssetRecord): SyncObjectSnapshot {
    const metadataHash
      = record.metadataHash
        ?? this.computeMetadataHash({
          size: record.size ?? null,
          etag: record.etag ?? null,
          lastModified: record.lastModified ?? null,
        })

    return {
      size: record.size ?? null,
      etag: record.etag ?? null,
      lastModified: record.lastModified ?? null,
      metadataHash,
    }
  }

  private computeMetadataHash(parts: {
    size: number | null
    etag: string | null
    lastModified: string | null
  }): string | null {
    const normalizedSize = parts.size !== null ? String(parts.size) : ''
    const normalizedEtag = parts.etag ?? ''
    const normalizedLastModified = parts.lastModified ?? ''
    const digestValue = `${normalizedEtag}::${normalizedSize}::${normalizedLastModified}`
    return digestValue === '::::' ? null : digestValue
  }

  private createManifestPayload(item: PhotoManifestItem): PhotoAssetManifest {
    return {
      version: CURRENT_PHOTO_MANIFEST_VERSION,
      data: structuredClone(item),
    }
  }

  private convertMbToBytes(value: number | null): number | null {
    if (value === null) {
      return null
    }
    return value * 1024 * 1024
  }

  private resolveImportBudget(libraryRemaining: number | null, monthlyRemaining: number | null): ImportBudget | null {
    const candidates: ImportBudget[] = []
    if (libraryRemaining !== null) {
      candidates.push({ reason: 'library_items', remaining: Math.max(libraryRemaining, 0) })
    }
    if (monthlyRemaining !== null) {
      candidates.push({ reason: 'monthly_process', remaining: monthlyRemaining })
    }
    return candidates.sort((left, right) => left.remaining - right.remaining)[0] ?? null
  }

  private resolveQuotaSkip(
    size: number | null,
    importedCount: number,
    limits: { importBudget: ImportBudget | null, maxObjectBytes: number | null },
  ): { quotaReason: QuotaReason, reason: string } | null {
    const { importBudget, maxObjectBytes } = limits
    if (maxObjectBytes !== null && size !== null && size > maxObjectBytes) {
      return {
        quotaReason: 'sync_object_size',
        reason: `Skipped - ${formatBytesToMb(size)} MB exceeds the ${formatBytesToMb(maxObjectBytes)} MB per-file sync limit of the current plan.`,
      }
    }
    if (importBudget && importedCount >= importBudget.remaining) {
      return {
        quotaReason: importBudget.reason,
        reason:
          importBudget.reason === 'library_items'
            ? 'Skipped - the library has reached the photo limit of the current plan.'
            : 'Skipped - the monthly photo allowance of the current plan is used up.',
      }
    }
    return null
  }

  private mapRecordToConflict(record: PhotoAssetRecord): DataSyncConflict {
    return {
      id: record.id,
      storageKey: record.storageKey,
      photoId: record.photoId,
      reason: record.conflictReason ?? null,
      payload: this.mapConflictPayloadToResponse(record.conflictPayload),
      manifestVersion: record.manifestVersion,
      manifest: record.manifest,
      storageProvider: record.storageProvider,
      syncedAt: record.syncedAt,
      updatedAt: record.updatedAt,
    }
  }

  private mapConflictPayloadToResponse(payload: PhotoAssetConflictPayload | null): ConflictPayload | null {
    if (!payload) {
      return null
    }

    return {
      type: payload.type,
      storageSnapshot: this.fromConflictSnapshot(payload.storageSnapshot),
      recordSnapshot: this.fromConflictSnapshot(payload.recordSnapshot),
      incomingStorageKey: payload.incomingStorageKey ?? null,
    }
  }

  private createConflictPayload(
    type: PhotoAssetConflictPayload['type'],
    payload: {
      storageSnapshot?: SyncObjectSnapshot | null
      recordSnapshot?: SyncObjectSnapshot | null
      incomingStorageKey?: string | null
    },
  ): PhotoAssetConflictPayload {
    return {
      type,
      storageSnapshot: this.toConflictSnapshot(payload.storageSnapshot ?? null),
      recordSnapshot: this.toConflictSnapshot(payload.recordSnapshot ?? null),
      incomingStorageKey: payload.incomingStorageKey ?? null,
    }
  }

  private extractConstraintViolation(error: unknown): { code?: string, constraint?: string, message?: string } | null {
    if (!error) {
      return null
    }

    if (typeof error === 'string') {
      return { message: error }
    }

    if (typeof error !== 'object') {
      return null
    }

    const candidate = error as {
      code?: unknown
      constraint?: unknown
      constraint_name?: unknown
      message?: unknown
      cause?: unknown
    }

    const code = typeof candidate.code === 'string' ? candidate.code : undefined
    const constraint
      = typeof candidate.constraint === 'string'
        ? candidate.constraint
        : typeof candidate.constraint_name === 'string'
          ? candidate.constraint_name
          : undefined
    const message = typeof candidate.message === 'string' ? candidate.message : undefined

    if (code || constraint) {
      return { code, constraint, message }
    }

    if ('cause' in candidate && candidate.cause) {
      const causeResult = this.extractConstraintViolation(candidate.cause)
      if (causeResult) {
        return causeResult
      }
    }

    if (message && (message.includes('duplicate key value') || message.includes('unique constraint'))) {
      return { message }
    }

    return null
  }

  private isUniqueConstraintViolation(error: { code?: string, message?: string }): boolean {
    if (error.code === UNIQUE_VIOLATION_CODE) {
      return true
    }

    if (error.message?.includes('duplicate key value') && error.message.includes('unique constraint')) {
      return true
    }

    return false
  }

  private isPhotoIdConstraintViolation(error: { constraint?: string, message?: string }): boolean {
    if (error.constraint === UNIQUE_CONSTRAINT_PHOTO_ID) {
      return true
    }

    if (error.message?.includes(UNIQUE_CONSTRAINT_PHOTO_ID)) {
      return true
    }

    return false
  }

  private isStorageKeyConstraintViolation(error: { constraint?: string, message?: string }): boolean {
    if (error.constraint === UNIQUE_CONSTRAINT_STORAGE_KEY) {
      return true
    }

    if (error.message?.includes(UNIQUE_CONSTRAINT_STORAGE_KEY)) {
      return true
    }

    return false
  }

  private toConflictSnapshot(snapshot: SyncObjectSnapshot | null): PhotoAssetConflictSnapshot | null {
    if (!snapshot) {
      return null
    }

    return {
      size: snapshot.size,
      etag: snapshot.etag,
      lastModified: snapshot.lastModified,
      metadataHash: snapshot.metadataHash,
    }
  }

  private fromConflictSnapshot(snapshot: PhotoAssetConflictSnapshot | null | undefined): SyncObjectSnapshot | null {
    if (!snapshot) {
      return null
    }

    return {
      size: snapshot.size,
      etag: snapshot.etag,
      lastModified: snapshot.lastModified,
      metadataHash: snapshot.metadataHash,
    }
  }

  private nowIso(): string {
    return new Date().toISOString()
  }

  private toIso(value: Date | string | null | undefined): string | null {
    if (!value) {
      return null
    }
    if (value instanceof Date) {
      return value.toISOString()
    }
    return value
  }

  private async resolveByStorage(
    record: PhotoAssetRecord,
    payload: PhotoAssetConflictPayload,
    dryRun: boolean,
    tenantId: string,
    db: ReturnType<DbAccessor['get']>,
  ): Promise<DataSyncAction> {
    const { builderConfig, storageConfig } = await this.resolveBuilderConfigForTenant(tenantId)
    const target = await this.photoStorageService.resolveCurrentStorageTarget(tenantId)

    const builder = this.photoBuilderService.createBuilder(builderConfig)
    const effectiveStorageConfig = storageConfig
    this.photoBuilderService.applyStorageConfig(builder, storageConfig)

    await builder.ensurePluginsReady()
    const storageManager = builder.getStorageManager()

    if (payload.type === 'photo-id-conflict') {
      const targetStorageKey = payload.incomingStorageKey
      if (!targetStorageKey) {
        throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
          message: 'Conflict payload missing incoming storage key. Rerun data sync before resolving.',
        })
      }

      const storageObjects = await storageManager.listImages()
      const storageObject = storageObjects.find(object => object.key === targetStorageKey)

      if (!storageObject) {
        throw new BizException(ErrorCode.IMAGE_PROCESSING_FAILED, {
          message: 'Incoming storage object no longer exists; rerun data sync before resolving.',
        })
      }

      const processResult = await this.safeProcessStorageObject(storageObject, builder, {
        existing: record.manifest?.data as PhotoManifestItem | undefined,
      })
      if (!processResult?.item) {
        throw new BizException(ErrorCode.IMAGE_PROCESSING_FAILED, {
          message: 'Failed to reprocess incoming storage object.',
        })
      }

      const storageSnapshot = this.createStorageSnapshot(storageObject)
      const manifestPayload = this.createManifestPayload(processResult.item)
      const now = this.nowIso()

      if (!dryRun) {
        const savedItem = processResult.item
        await db.transaction(async (tx) => {
          await tx
            .update(photoAssets)
            .set({
              photoId: savedItem.id,
              storageKey: targetStorageKey,
              storageProvider: effectiveStorageConfig.provider,
              size: storageSnapshot.size,
              etag: storageSnapshot.etag,
              lastModified: storageSnapshot.lastModified,
              metadataHash: storageSnapshot.metadataHash,
              manifestVersion: CURRENT_PHOTO_MANIFEST_VERSION,
              manifest: manifestPayload,
              syncStatus: 'synced',
              conflictReason: null,
              conflictPayload: null,
              syncedAt: now,
              updatedAt: now,
            })
            .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
          await this.photoCommitRecorder.commitOn(tx as unknown as DrizzleDb, {
            tenantId,
            target,
            record: { storageKey: targetStorageKey, size: storageSnapshot.size, etag: storageSnapshot.etag },
            item: savedItem,
          })
        })
      }

      return {
        type: 'update',
        storageKey: targetStorageKey,
        photoId: processResult.item.id,
        applied: !dryRun,
        resolution: ConflictResolutionStrategy.PREFER_STORAGE,
        reason: 'Updated record using incoming storage object after photo ID conflict.',
        snapshots: {
          before: this.createRecordSnapshot(record),
          after: storageSnapshot,
        },
        manifestBefore: record.manifest.data,
        manifestAfter: processResult.item,
      }
    }

    const storageObjects = await storageManager.listImages()
    const storageObject = storageObjects.find(object => object.key === record.storageKey)

    if (!storageObject) {
      throw new BizException(ErrorCode.IMAGE_PROCESSING_FAILED, {
        message: 'Storage object no longer exists; rerun data sync before resolving.',
      })
    }

    const processResult = await this.safeProcessStorageObject(storageObject, builder, {
      existing: record.manifest?.data as PhotoManifestItem | undefined,
    })
    if (!processResult?.item) {
      throw new BizException(ErrorCode.IMAGE_PROCESSING_FAILED, { message: 'Failed to reprocess storage object.' })
    }

    const storageSnapshot = this.createStorageSnapshot(storageObject)
    const manifestPayload = this.createManifestPayload(processResult.item)
    const now = this.nowIso()

    if (!dryRun) {
      const savedItem = processResult.item
      await db.transaction(async (tx) => {
        await tx
          .update(photoAssets)
          .set({
            photoId: savedItem.id,
            storageProvider: effectiveStorageConfig.provider,
            size: storageSnapshot.size,
            etag: storageSnapshot.etag,
            lastModified: storageSnapshot.lastModified,
            metadataHash: storageSnapshot.metadataHash,
            manifestVersion: CURRENT_PHOTO_MANIFEST_VERSION,
            manifest: manifestPayload,
            syncStatus: 'synced',
            conflictReason: null,
            conflictPayload: null,
            syncedAt: now,
            updatedAt: now,
          })
          .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
        await this.photoCommitRecorder.commitOn(tx as unknown as DrizzleDb, {
          tenantId,
          target,
          record: { storageKey: record.storageKey, size: storageSnapshot.size, etag: storageSnapshot.etag },
          item: savedItem,
        })
      })
    }

    return {
      type: 'update',
      storageKey: record.storageKey,
      photoId: processResult.item.id,
      applied: !dryRun,
      resolution: ConflictResolutionStrategy.PREFER_STORAGE,
      reason: 'Updated record using latest storage metadata.',
      snapshots: {
        before: this.createRecordSnapshot(record),
        after: storageSnapshot,
      },
      manifestBefore: record.manifest.data,
      manifestAfter: processResult.item,
    }
  }

  private async resolveByDatabase(
    record: PhotoAssetRecord,
    payload: PhotoAssetConflictPayload,
    dryRun: boolean,
    tenantId: string,
    db: ReturnType<DbAccessor['get']>,
  ): Promise<DataSyncAction> {
    const recordSnapshot = this.createRecordSnapshot(record)

    if (payload.type === 'missing-in-storage') {
      if (dryRun) {
        return {
          type: 'update',
          storageKey: record.storageKey,
          photoId: record.photoId,
          applied: false,
          resolution: ConflictResolutionStrategy.PREFER_DATABASE,
          reason: 'Preview - would retain database record despite missing storage.',
          snapshots: {
            before: recordSnapshot,
          },
          manifestBefore: record.manifest.data,
          manifestAfter: record.manifest.data,
        }
      }

      const now = this.nowIso()
      await db
        .update(photoAssets)
        .set({
          storageProvider: DATABASE_ONLY_PROVIDER,
          syncStatus: 'synced',
          conflictReason: null,
          conflictPayload: null,
          syncedAt: now,
          updatedAt: now,
        })
        .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))

      return {
        type: 'update',
        storageKey: record.storageKey,
        photoId: record.photoId,
        applied: true,
        resolution: ConflictResolutionStrategy.PREFER_DATABASE,
        reason: 'Marked record as database-only after missing storage reconciliation.',
        snapshots: {
          before: recordSnapshot,
        },
        manifestBefore: record.manifest.data,
        manifestAfter: record.manifest.data,
      }
    }

    const storageSnapshot = this.fromConflictSnapshot(payload.storageSnapshot)
    if (!storageSnapshot) {
      throw new BizException(ErrorCode.COMMON_CONFLICT, {
        message: 'Missing storage snapshot to resolve metadata mismatch.',
      })
    }

    if (payload.type === 'photo-id-conflict') {
      if (dryRun) {
        return {
          type: 'update',
          storageKey: record.storageKey,
          photoId: record.photoId,
          applied: false,
          resolution: ConflictResolutionStrategy.PREFER_DATABASE,
          reason: 'Preview - would keep existing database record despite duplicate photo ID.',
          snapshots: {
            before: recordSnapshot,
            after: storageSnapshot,
          },
          manifestBefore: record.manifest.data,
          manifestAfter: record.manifest.data,
        }
      }

      const now = this.nowIso()
      await db
        .update(photoAssets)
        .set({
          syncStatus: 'synced',
          conflictReason: null,
          conflictPayload: null,
          syncedAt: now,
          updatedAt: now,
        })
        .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))

      return {
        type: 'update',
        storageKey: record.storageKey,
        photoId: record.photoId,
        applied: true,
        resolution: ConflictResolutionStrategy.PREFER_DATABASE,
        reason: 'Kept existing database record despite duplicate photo ID.',
        snapshots: {
          before: recordSnapshot,
          after: storageSnapshot,
        },
        manifestBefore: record.manifest.data,
        manifestAfter: record.manifest.data,
      }
    }

    if (!dryRun) {
      const now = this.nowIso()
      await db
        .update(photoAssets)
        .set({
          size: storageSnapshot.size,
          etag: storageSnapshot.etag,
          lastModified: storageSnapshot.lastModified,
          metadataHash: storageSnapshot.metadataHash,
          syncStatus: 'synced',
          conflictReason: null,
          conflictPayload: null,
          syncedAt: now,
          updatedAt: now,
        })
        .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
    }

    return {
      type: 'update',
      storageKey: record.storageKey,
      photoId: record.photoId,
      applied: !dryRun,
      resolution: ConflictResolutionStrategy.PREFER_DATABASE,
      reason: 'Marked conflict as resolved in favor of database manifest.',
      snapshots: {
        before: recordSnapshot,
        after: storageSnapshot,
      },
      manifestBefore: record.manifest.data,
      manifestAfter: record.manifest.data,
    }
  }
}
