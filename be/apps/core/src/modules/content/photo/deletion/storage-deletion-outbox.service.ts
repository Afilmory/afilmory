import type { StorageDeletionObjectKind, StorageDeletionReason } from '@afilmory/db'
import { photoAssets, storageDeletionOutbox } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import type { DrizzleDb } from '@core/database/tokens'
import { createLogger } from '@tsuki-hono/common'
import { and, asc, eq, inArray, lte, or, sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { PhotoStorageService } from '../storage/photo-storage.service'
import { StorageClientFactory } from '../storage/storage-client.factory'

export interface StorageDeletionEntry {
  tenantId: string
  storageProvider: string
  providerKey: string
  objectKind: StorageDeletionObjectKind
  storageKey: string
  photoId?: string | null
  reason: StorageDeletionReason
}

export type StorageDeletionOutcome = 'deleted' | 'still-referenced' | 'retry' | 'failed' | 'not-due'

type OutboxRow = typeof storageDeletionOutbox.$inferSelect

const MAX_ATTEMPTS = 10
const LEASE_MS = 5 * 60 * 1000
const MAX_RETRY_DELAY_MS = 60 * 60 * 1000

/** How long an upload's files may sit in storage before an uncommitted upload is cleaned up. */
export const UPLOAD_INTENT_GRACE_MS = 60 * 60 * 1000

function entryIdentity(entry: StorageDeletionEntry): string {
  return [entry.tenantId, entry.storageProvider, entry.providerKey, entry.storageKey].join('\u0000')
}

@injectable()
export class StorageDeletionOutboxService {
  private readonly logger = createLogger('StorageDeletionOutbox')

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly photoStorageService: PhotoStorageService,
    private readonly storageClientFactory: StorageClientFactory,
  ) {}

  /**
   * Records objects to delete, on the caller's transaction, so they are deleted exactly when the
   * rows that pointed at them are gone. `delayMs` defers an entry (upload intents).
   */
  async enqueueOn(
    executor: DrizzleDb,
    entries: readonly StorageDeletionEntry[],
    options: { delayMs?: number } = {},
  ): Promise<string[]> {
    const unique = new Map<string, StorageDeletionEntry>()
    for (const entry of entries) {
      // An empty key is only meaningful for a prefix: the whole storage of the tenant.
      const hasKey = entry.storageKey.trim().length > 0 || entry.objectKind === 'prefix'
      if (hasKey && !unique.has(entryIdentity(entry))) {
        unique.set(entryIdentity(entry), entry)
      }
    }
    if (unique.size === 0) {
      return []
    }

    const now = new Date()
    const nowIso = now.toISOString()
    const dueAt = new Date(now.getTime() + (options.delayMs ?? 0)).toISOString()
    const rows = await executor
      .insert(storageDeletionOutbox)
      .values(
        Array.from(unique.values(), entry => ({
          ...entry,
          photoId: entry.photoId ?? null,
          status: 'pending' as const,
          attempts: 0,
          nextAttemptAt: dueAt,
          createdAt: nowIso,
          updatedAt: nowIso,
        })),
      )
      .returning({ id: storageDeletionOutbox.id })
    return rows.map(row => row.id)
  }

  /** Cancels the deferred cleanup of uploaded objects, on the transaction that commits their row. */
  async clearUploadIntentsOn(
    executor: DrizzleDb,
    target: { tenantId: string, providerKey: string },
    storageKeys: readonly string[],
  ): Promise<void> {
    const keys = storageKeys.filter(key => key.length > 0)
    if (keys.length === 0) {
      return
    }
    await executor
      .delete(storageDeletionOutbox)
      .where(
        and(
          eq(storageDeletionOutbox.tenantId, target.tenantId),
          eq(storageDeletionOutbox.providerKey, target.providerKey),
          eq(storageDeletionOutbox.reason, 'upload.intent'),
          inArray(storageDeletionOutbox.storageKey, keys),
        ),
      )
  }

  async listDueIds(options: { limit?: number, now?: Date } = {}): Promise<string[]> {
    const now = (options.now ?? new Date()).toISOString()
    const rows = await this.dbAccessor
      .get()
      .select({ id: storageDeletionOutbox.id })
      .from(storageDeletionOutbox)
      .where(and(eq(storageDeletionOutbox.status, 'pending'), lte(storageDeletionOutbox.nextAttemptAt, now)))
      .orderBy(asc(storageDeletionOutbox.nextAttemptAt))
      .limit(options.limit ?? 500)
    return rows.map(row => row.id)
  }

  /** Processes every entry that is due; the recovery loop and tests use it. */
  async drainDue(options: { limit?: number, now?: Date } = {}): Promise<StorageDeletionOutcome[]> {
    const outcomes: StorageDeletionOutcome[] = []
    for (const id of await this.listDueIds(options)) {
      outcomes.push(await this.process(id, options.now))
    }
    return outcomes
  }

  /**
   * Deletes one entry's object from the storage the entry names. Idempotent: a missing object is a
   * success, and an object a live row points at again (re-uploaded to the same key) is left alone.
   */
  async process(id: string, now: Date = new Date()): Promise<StorageDeletionOutcome> {
    const entry = await this.claim(id, now)
    if (!entry) {
      return 'not-due'
    }

    try {
      if (entry.objectKind !== 'prefix' && (await this.isStillReferenced(entry))) {
        await this.remove(entry.id)
        return 'still-referenced'
      }

      const storageConfig = await this.photoStorageService.resolveStorageConfigByProviderKey(
        entry.tenantId,
        entry.storageProvider,
        entry.providerKey,
      )
      if (!storageConfig) {
        return await this.giveUp(entry, `storage provider ${entry.providerKey} is no longer configured`)
      }

      const storage = this.storageClientFactory.create(storageConfig)
      if (entry.objectKind === 'prefix') {
        await storage.deleteFolder(entry.storageKey)
      }
      else {
        await storage.deleteFile(entry.storageKey)
      }
      await this.remove(entry.id)
      return 'deleted'
    }
    catch (error) {
      return await this.recordFailure(entry, error, now)
    }
  }

  private async claim(id: string, now: Date): Promise<OutboxRow | null> {
    const leaseUntil = new Date(now.getTime() + LEASE_MS).toISOString()
    const [entry] = await this.dbAccessor
      .get()
      .update(storageDeletionOutbox)
      .set({ nextAttemptAt: leaseUntil, updatedAt: now.toISOString() })
      .where(
        and(
          eq(storageDeletionOutbox.id, id),
          eq(storageDeletionOutbox.status, 'pending'),
          lte(storageDeletionOutbox.nextAttemptAt, now.toISOString()),
        ),
      )
      .returning()
    return entry ?? null
  }

  private async isStillReferenced(entry: OutboxRow): Promise<boolean> {
    const scope = and(eq(photoAssets.tenantId, entry.tenantId), eq(photoAssets.storageProvider, entry.storageProvider))
    const match
      = entry.objectKind === 'thumbnail'
        ? entry.photoId
          ? eq(photoAssets.photoId, entry.photoId)
          : undefined
        : or(
            eq(photoAssets.storageKey, entry.storageKey),
            sql`${photoAssets.manifest}->'data'->'video'->>'s3Key' = ${entry.storageKey}`,
          )
    if (!match) {
      return false
    }
    const rows = await this.dbAccessor
      .get()
      .select({ id: photoAssets.id })
      .from(photoAssets)
      .where(and(scope, match))
      .limit(1)
    return rows.length > 0
  }

  private async remove(id: string): Promise<void> {
    await this.dbAccessor.get().delete(storageDeletionOutbox).where(eq(storageDeletionOutbox.id, id))
  }

  private async recordFailure(entry: OutboxRow, error: unknown, now: Date): Promise<StorageDeletionOutcome> {
    const attempts = entry.attempts + 1
    const message = error instanceof Error ? error.message : String(error)
    if (attempts >= MAX_ATTEMPTS) {
      return await this.giveUp(entry, message, attempts)
    }
    const delayMs = Math.min(MAX_RETRY_DELAY_MS, 2 ** attempts * 30_000)
    await this.dbAccessor
      .get()
      .update(storageDeletionOutbox)
      .set({
        attempts,
        lastError: message.slice(0, 2000),
        nextAttemptAt: new Date(now.getTime() + delayMs).toISOString(),
        updatedAt: now.toISOString(),
      })
      .where(eq(storageDeletionOutbox.id, entry.id))
    this.logger.warn('Failed to delete storage object; will retry', {
      id: entry.id,
      tenantId: entry.tenantId,
      storageKey: entry.storageKey,
      attempts,
      error: message,
    })
    return 'retry'
  }

  private async giveUp(
    entry: OutboxRow,
    message: string,
    attempts = entry.attempts + 1,
  ): Promise<StorageDeletionOutcome> {
    await this.dbAccessor
      .get()
      .update(storageDeletionOutbox)
      .set({ status: 'failed', attempts, lastError: message.slice(0, 2000), updatedAt: new Date().toISOString() })
      .where(eq(storageDeletionOutbox.id, entry.id))
    this.logger.error('Gave up deleting a storage object; it is orphaned until removed by hand', {
      id: entry.id,
      tenantId: entry.tenantId,
      storageProvider: entry.storageProvider,
      providerKey: entry.providerKey,
      storageKey: entry.storageKey,
      reason: entry.reason,
      attempts,
      error: message,
    })
    return 'failed'
  }
}
