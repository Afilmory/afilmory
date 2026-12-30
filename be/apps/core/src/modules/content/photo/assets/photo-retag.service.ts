import path from 'node:path'

import type { StorageManager, StorageObject } from '@afilmory/builder'
import { createStorageKeyNormalizer } from '@afilmory/builder/photo/index.js'
import type { StorageDeletionObjectKind } from '@afilmory/db'
import { DATABASE_ONLY_PROVIDER, photoAssets } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import type { DrizzleDb } from '@core/database/tokens'
import { BizException, ErrorCode } from '@core/errors'
import { ManagedStorageService } from '@core/modules/platform/managed-storage/managed-storage.service'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { createLogger } from '@tsuki-hono/common'
import { and, eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { ManifestSyncService } from '../../manifest-sync/manifest-sync.service'
import { StorageDeletionQueue } from '../deletion/storage-deletion.queue'
import type { StorageDeletionEntry } from '../deletion/storage-deletion-outbox.service'
import { StorageDeletionOutboxService } from '../deletion/storage-deletion-outbox.service'
import type { StorageTarget } from '../storage/photo-storage.service'
import { PhotoStorageService } from '../storage/photo-storage.service'
import { livePhotoVideoKey, managedProviderKeyOf } from '../storage/photo-storage-keys'
import { normalizeKeyPath } from '../storage/storage.utils'
import { StorageClientFactory } from '../storage/storage-client.factory'
import type { PhotoAssetListItem } from './photo-asset.types'
import { inferContentTypeFromKey } from './storage.utils'

const SURROUNDING_SLASHES_PATTERN = /^\/+|\/+$/g
const PATH_SEPARATORS_PATTERN = /[\\/]+/g
const WHITESPACE_RUN_PATTERN = /\s+/g
const TRAILING_SLASHES_PATTERN = /\/+$/

function joinSegments(...segments: Array<string | null | undefined>): string {
  return segments
    .filter((segment): segment is string => Boolean(segment))
    .map(segment => segment.replaceAll(SURROUNDING_SLASHES_PATTERN, ''))
    .filter(segment => segment.length > 0)
    .join('/')
}

function snapshotOf(object: StorageObject) {
  const lastModified = object.lastModified ? object.lastModified.toISOString() : null
  const digest = `${object.etag ?? ''}::${object.size ?? ''}::${lastModified ?? ''}`
  return {
    size: object.size ?? null,
    etag: object.etag ?? null,
    lastModified,
    metadataHash: digest === '::::' ? null : digest,
  }
}

/**
 * Moves a photo into its tag directory without ever leaving it half-moved. The original and its
 * live photo video are copied to their new keys first; the row, its quota references and the
 * deletion of the old keys (through the outbox) then commit together. If anything fails before the
 * commit, the copies are removed and the photo stays where its record says.
 */
@injectable()
export class PhotoRetagService {
  private readonly logger = createLogger('PhotoRetag')

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly photoStorageService: PhotoStorageService,
    private readonly storageClientFactory: StorageClientFactory,
    private readonly managedStorageService: ManagedStorageService,
    private readonly outbox: StorageDeletionOutboxService,
    private readonly queue: StorageDeletionQueue,
    private readonly manifestSyncService: ManifestSyncService,
  ) {}

  async updateAssetTags(assetId: string, tagsInput: readonly string[]): Promise<PhotoAssetListItem> {
    const tenantId = requireTenantContext().tenant.id
    const db = this.dbAccessor.get()

    if (!assetId) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '缺少资源 ID' })
    }

    const [record] = await db
      .select()
      .from(photoAssets)
      .where(and(eq(photoAssets.tenantId, tenantId), eq(photoAssets.id, assetId)))
      .limit(1)
    if (!record) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: '未找到指定的图片资源' })
    }
    if (!record.manifest?.data) {
      throw new BizException(ErrorCode.PHOTO_MANIFEST_GENERATION_FAILED, { message: '该资源缺少有效的清单数据' })
    }
    if (record.storageProvider === DATABASE_ONLY_PROVIDER) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '数据库占位资源不支持修改标签' })
    }

    const normalizedTags = this.normalizeTagList(tagsInput)
    // The storage this photo lives in, not whatever the workspace uses now.
    const target = await this.photoStorageService.resolveRecordStorageTarget(tenantId, record.storageProvider)
    const storage = this.storageClientFactory.create(target.storageConfig)
    const newStorageKey = this.resolveTaggedKey(record.storageKey, normalizedTags, target)
    const isMoving = newStorageKey !== record.storageKey

    const manifest = structuredClone(record.manifest)
    const photoData = manifest.data
    const previousVideoKey = livePhotoVideoKey(record.manifest)
    const nextVideoKey = previousVideoKey ? this.resolveVideoKey(previousVideoKey, newStorageKey) : null
    const copiedKeys: Array<{ key: string, kind: StorageDeletionObjectKind }> = []

    try {
      let storageSnapshot: ReturnType<typeof snapshotOf> | null = null
      if (isMoving) {
        const copied = await storage.copyFile(record.storageKey, newStorageKey, {
          contentType: inferContentTypeFromKey(newStorageKey),
        })
        copiedKeys.push({ key: newStorageKey, kind: 'original' })
        storageSnapshot = snapshotOf({ ...copied, key: newStorageKey })

        if (previousVideoKey && nextVideoKey && nextVideoKey !== previousVideoKey) {
          await storage.copyFile(previousVideoKey, nextVideoKey, { contentType: inferContentTypeFromKey(nextVideoKey) })
          copiedKeys.push({ key: nextVideoKey, kind: 'video' })
        }
        if (nextVideoKey && photoData.video?.type === 'live-photo') {
          photoData.video = {
            ...photoData.video,
            s3Key: nextVideoKey,
            videoUrl: await Promise.resolve(storage.generatePublicUrl(nextVideoKey)),
          }
        }
        if (storageSnapshot.size !== null) {
          photoData.size = storageSnapshot.size
        }
        if (storageSnapshot.lastModified) {
          photoData.lastModified = storageSnapshot.lastModified
        }
      }

      const publicUrl = await this.publicUrl(storage, newStorageKey)
      photoData.tags = normalizedTags
      photoData.originalUrl = publicUrl ?? photoData.originalUrl
      photoData.s3Key = newStorageKey

      const now = new Date().toISOString()
      const updatePayload: Partial<typeof photoAssets.$inferInsert> = {
        storageKey: newStorageKey,
        manifest,
        updatedAt: now,
        syncStatus: 'synced',
        ...(storageSnapshot ? { ...storageSnapshot, syncedAt: now } : {}),
      }

      const committed = await db.transaction(async (tx) => {
        const executor = tx as unknown as DrizzleDb
        const [saved] = await tx
          .update(photoAssets)
          .set(updatePayload)
          .where(and(eq(photoAssets.id, record.id), eq(photoAssets.tenantId, tenantId)))
          .returning()
        if (!saved) {
          return null
        }

        let entryIds: string[] = []
        if (isMoving) {
          const renames = [
            { from: record.storageKey, to: newStorageKey },
            ...(previousVideoKey && nextVideoKey ? [{ from: previousVideoKey, to: nextVideoKey }] : []),
          ]
          const providerKey = managedProviderKeyOf(target.storageConfig)
          if (providerKey) {
            await this.managedStorageService.renameFileReferences(providerKey, tenantId, renames, executor)
          }
          entryIds = await this.outbox.enqueueOn(
            executor,
            renames
              .filter(rename => rename.from !== rename.to)
              .map(rename =>
                this.entry(tenantId, target, rename.from, rename.from === record.storageKey ? 'original' : 'video')),
          )
        }

        const [change] = await this.manifestSyncService.recordDraftsOn(executor, tenantId, [
          { operation: 'upsert', record: saved, publicUrl },
        ])
        return { saved, change, entryIds }
      })

      if (!committed) {
        throw new BizException(ErrorCode.COMMON_INTERNAL_SERVER_ERROR, { message: '更新标签失败，请稍后再试' })
      }

      this.manifestSyncService.emitChanged(tenantId, [committed.change])
      await this.queue.enqueue(committed.entryIds)

      const { saved } = committed
      return {
        id: saved.id,
        photoId: saved.photoId,
        storageKey: saved.storageKey,
        storageProvider: saved.storageProvider,
        manifest: saved.manifest,
        syncedAt: saved.syncedAt,
        updatedAt: saved.updatedAt,
        createdAt: saved.createdAt,
        publicUrl,
        size: saved.size ?? null,
        syncStatus: saved.syncStatus,
        change: committed.change,
      }
    }
    catch (error) {
      await this.discardCopies(storage, tenantId, target, copiedKeys)
      throw error
    }
  }

  /** Removes copies a failed move made; one that cannot be removed now goes to the outbox. */
  private async discardCopies(
    storage: StorageManager,
    tenantId: string,
    target: StorageTarget,
    copies: ReadonlyArray<{ key: string, kind: StorageDeletionObjectKind }>,
  ): Promise<void> {
    const leftovers: StorageDeletionEntry[] = []
    for (const copy of copies) {
      try {
        await storage.deleteFile(copy.key)
      }
      catch (error) {
        this.logger.error('Failed to remove a copy left by a failed retag; queued for deletion', {
          tenantId,
          storageKey: copy.key,
          error,
        })
        leftovers.push(this.entry(tenantId, target, copy.key, copy.kind))
      }
    }
    if (leftovers.length > 0) {
      await this.queue.enqueue(await this.outbox.enqueueOn(this.dbAccessor.get(), leftovers))
    }
  }

  private entry(
    tenantId: string,
    target: StorageTarget,
    storageKey: string,
    objectKind: StorageDeletionObjectKind,
  ): StorageDeletionEntry {
    return {
      tenantId,
      storageProvider: target.storageProvider,
      providerKey: target.providerKey,
      objectKind,
      storageKey,
      reason: 'tag.move',
    }
  }

  private resolveTaggedKey(storageKey: string, tags: readonly string[], target: StorageTarget): string {
    const sanitizedKey = normalizeKeyPath(storageKey)
    const relativeKey = createStorageKeyNormalizer(target.storageConfig)(sanitizedKey)
    const fileName = path.basename(relativeKey || sanitizedKey)
    if (!fileName) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '无法解析当前图片文件名' })
    }
    const prefix = this.extractStoragePrefix(sanitizedKey, relativeKey)
    const tagDirectory = tags.length > 0 ? joinSegments(...tags) : null
    const newRelativeKey = normalizeKeyPath(tagDirectory ? `${tagDirectory}/${fileName}` : fileName)
    return prefix ? joinSegments(prefix, newRelativeKey) : newRelativeKey
  }

  private resolveVideoKey(videoKey: string, newPhotoKey: string): string | null {
    const extension = path.extname(newPhotoKey)
    const base = extension ? newPhotoKey.slice(0, -extension.length) : newPhotoKey
    return base ? `${base}${path.extname(videoKey) || '.mov'}` : null
  }

  private async publicUrl(storage: StorageManager, key: string): Promise<string | null> {
    try {
      return await Promise.resolve(storage.generatePublicUrl(key))
    }
    catch {
      return null
    }
  }

  private extractStoragePrefix(fullKey: string, relativeKey: string): string | null {
    if (!fullKey || fullKey === relativeKey) {
      return null
    }
    const diffLength = fullKey.length - relativeKey.length
    if (diffLength <= 0) {
      return null
    }
    const prefix = fullKey.slice(0, diffLength).replace(TRAILING_SLASHES_PATTERN, '')
    return prefix.length > 0 ? prefix : null
  }

  private normalizeTagList(input: readonly string[] | undefined): string[] {
    if (!Array.isArray(input) || input.length === 0) {
      return []
    }
    const seen = new Set<string>()
    const normalized: string[] = []
    for (const raw of input) {
      if (typeof raw !== 'string') {
        continue
      }
      const sanitized = raw.replaceAll(PATH_SEPARATORS_PATTERN, '-').replaceAll(WHITESPACE_RUN_PATTERN, ' ').trim()
      if (!sanitized || sanitized === '.' || sanitized === '..') {
        continue
      }
      const truncated = sanitized.slice(0, 64)
      const key = truncated.toLowerCase()
      if (seen.has(key)) {
        continue
      }
      seen.add(key)
      normalized.push(truncated)
      if (normalized.length >= 32) {
        break
      }
    }
    return normalized
  }
}
