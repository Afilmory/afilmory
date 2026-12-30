import type { ManagedStorageMetadata } from '@afilmory/db'
import { managedStorageFileReferences, managedStorageUsages } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import type { DrizzleDb } from '@core/database/tokens'
import { BizException, ErrorCode } from '@core/errors'
import {
  normalizeDate,
  normalizeInteger,
  normalizeNumber,
  normalizeString,
  requireString,
} from '@core/helpers/normalize.helper'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

export interface ManagedStorageUsageSnapshotInput {
  tenantId?: string | null
  providerKey: string
  totalBytes: number
  operation?: string | null
  fileCount?: number
  recordedAt?: Date | string
  periodStart?: Date | string | null
  periodEnd?: Date | string | null
}

export interface ManagedStorageFileReferenceInput {
  tenantId?: string | null
  providerKey: string
  storageProvider?: string | null
  storageKey: string
  size?: number | null
  contentType?: string | null
  etag?: string | null
  referenceType?: string | null
  referenceId?: string | null
  metadata?: ManagedStorageMetadata | null
}

const LEADING_SLASHES = /^\/+/

/** Reference types that belong to a photo row; their `reference_id` is the photo id. */
export const PHOTO_REFERENCE_TYPES = ['photo.asset', 'photo.asset.video'] as const

@injectable()
export class ManagedStorageService {
  constructor(private readonly dbAccessor: DbAccessor) {}

  async recordUsageSnapshot(input: ManagedStorageUsageSnapshotInput): Promise<void> {
    const tenantId = this.resolveTenantId(input.tenantId)
    const now = new Date().toISOString()

    const payload: typeof managedStorageUsages.$inferInsert = {
      tenantId,
      providerKey: requireString(input.providerKey, 'providerKey'),
      operation: normalizeString(input.operation),
      totalBytes: normalizeNumber(input.totalBytes),
      fileCount: normalizeInteger(input.fileCount),
      periodStart: normalizeDate(input.periodStart),
      periodEnd: normalizeDate(input.periodEnd),
      recordedAt: normalizeDate(input.recordedAt) ?? now,
      createdAt: now,
      updatedAt: now,
    }

    const db = this.dbAccessor.get()
    await db.insert(managedStorageUsages).values(payload)
  }

  async getUsageTotals(
    providerKey: string,
    tenantId?: string | null,
  ): Promise<{ totalBytes: number, fileCount: number }> {
    const resolvedTenantId = this.resolveTenantId(tenantId)
    const normalizedProviderKey = requireString(providerKey, 'providerKey')
    const db = this.dbAccessor.get()

    const [row] = await db
      .select({
        totalBytes: sql<number>`coalesce(sum(${managedStorageFileReferences.size}), 0)`,
        fileCount: sql<number>`count(*)`,
      })
      .from(managedStorageFileReferences)
      .where(
        and(
          eq(managedStorageFileReferences.tenantId, resolvedTenantId),
          eq(managedStorageFileReferences.providerKey, normalizedProviderKey),
        ),
      )

    return {
      totalBytes: Number(row?.totalBytes ?? 0),
      fileCount: Number(row?.fileCount ?? 0),
    }
  }

  async getUsageTotalsForTenants(
    providerKey: string,
    tenantIds: readonly string[],
  ): Promise<Record<string, { totalBytes: number, fileCount: number }>> {
    const normalizedProviderKey = requireString(providerKey, 'providerKey')
    const normalizedTenantIds = Array.from(
      new Set((tenantIds ?? []).filter((id): id is string => typeof id === 'string' && id.trim().length > 0)),
    )
    if (normalizedTenantIds.length === 0) {
      return {}
    }

    const db = this.dbAccessor.get()
    const rows = await db
      .select({
        tenantId: managedStorageFileReferences.tenantId,
        totalBytes: sql<number>`coalesce(sum(${managedStorageFileReferences.size}), 0)`,
        fileCount: sql<number>`count(*)`,
      })
      .from(managedStorageFileReferences)
      .where(
        and(
          eq(managedStorageFileReferences.providerKey, normalizedProviderKey),
          inArray(managedStorageFileReferences.tenantId, normalizedTenantIds),
        ),
      )
      .groupBy(managedStorageFileReferences.tenantId)

    const totals: Record<string, { totalBytes: number, fileCount: number }> = {}
    for (const row of rows) {
      const { tenantId } = row
      if (!tenantId) {
        continue
      }
      totals[tenantId] = {
        totalBytes: Number(row.totalBytes ?? 0),
        fileCount: Number(row.fileCount ?? 0),
      }
    }
    return totals
  }

  async deleteFileReferences(
    providerKey: string,
    storageKeys: string[],
    tenantId?: string | null,
    executor?: DrizzleDb,
  ): Promise<void> {
    const resolvedTenantId = this.resolveTenantId(tenantId)
    const normalizedProviderKey = requireString(providerKey, 'providerKey')
    const normalizedKeys = storageKeys
      .map(key => this.normalizeStorageKey(key))
      .filter((key): key is string => typeof key === 'string' && key.length > 0)

    if (normalizedKeys.length === 0) {
      return
    }

    const db = executor ?? this.dbAccessor.get()
    await db
      .delete(managedStorageFileReferences)
      .where(
        and(
          eq(managedStorageFileReferences.tenantId, resolvedTenantId),
          eq(managedStorageFileReferences.providerKey, normalizedProviderKey),
          inArray(managedStorageFileReferences.storageKey, normalizedKeys),
        ),
      )
  }

  /**
   * Drops every quota reference of deleted photos: by key, and by photo id so a reference left at an
   * old key (a move that never renamed it) goes too. Runs on the caller's transaction.
   */
  async deletePhotoReferences(
    executor: DrizzleDb,
    tenantId: string,
    target: { storageKeys: readonly string[], photoIds: readonly string[] },
  ): Promise<void> {
    const storageKeys = target.storageKeys
      .filter(key => typeof key === 'string' && key.trim().length > 0)
      .map(key => this.normalizeStorageKey(key))
    const photoIds = target.photoIds.filter(id => typeof id === 'string' && id.length > 0)
    const conditions = [
      storageKeys.length > 0 ? inArray(managedStorageFileReferences.storageKey, storageKeys) : undefined,
      photoIds.length > 0
        ? and(
            inArray(managedStorageFileReferences.referenceType, [...PHOTO_REFERENCE_TYPES]),
            inArray(managedStorageFileReferences.referenceId, photoIds),
          )
        : undefined,
    ].filter(condition => condition !== undefined)
    if (conditions.length === 0) {
      return
    }
    await executor
      .delete(managedStorageFileReferences)
      .where(and(eq(managedStorageFileReferences.tenantId, tenantId), or(...conditions)))
  }

  /** Points references at the keys their files were moved to, keeping size and metadata. */
  async renameFileReferences(
    providerKey: string,
    tenantId: string,
    renames: ReadonlyArray<{ from: string, to: string }>,
    executor?: DrizzleDb,
  ): Promise<void> {
    const resolvedTenantId = this.resolveTenantId(tenantId)
    const normalizedProviderKey = requireString(providerKey, 'providerKey')
    const db = executor ?? this.dbAccessor.get()
    const now = new Date().toISOString()

    for (const rename of renames) {
      if (!rename.from?.trim() || !rename.to?.trim()) {
        continue
      }
      const from = this.normalizeStorageKey(rename.from)
      const to = this.normalizeStorageKey(rename.to)
      if (from === to) {
        continue
      }
      await db
        .update(managedStorageFileReferences)
        .set({ storageKey: to, updatedAt: now })
        .where(
          and(
            eq(managedStorageFileReferences.tenantId, resolvedTenantId),
            eq(managedStorageFileReferences.providerKey, normalizedProviderKey),
            eq(managedStorageFileReferences.storageKey, from),
          ),
        )
    }
  }

  async upsertFileReference(input: ManagedStorageFileReferenceInput, executor?: DrizzleDb): Promise<void> {
    const tenantId = this.resolveTenantId(input.tenantId)
    const now = new Date().toISOString()
    const storageKey = this.normalizeStorageKey(input.storageKey)

    const insertPayload: typeof managedStorageFileReferences.$inferInsert = {
      tenantId,
      providerKey: requireString(input.providerKey, 'providerKey'),
      storageProvider: normalizeString(input.storageProvider),
      storageKey,
      size: normalizeNumber(input.size),
      contentType: normalizeString(input.contentType),
      etag: normalizeString(input.etag),
      referenceType: normalizeString(input.referenceType),
      referenceId: normalizeString(input.referenceId),
      metadata: input.metadata ?? null,
      createdAt: now,
      updatedAt: now,
    }

    const updatePayload: Partial<typeof managedStorageFileReferences.$inferInsert> = {
      providerKey: insertPayload.providerKey,
      updatedAt: now,
    }

    if (input.storageProvider !== undefined) {
      updatePayload.storageProvider = insertPayload.storageProvider
    }
    if (input.size !== undefined) {
      updatePayload.size = insertPayload.size
    }
    if (input.contentType !== undefined) {
      updatePayload.contentType = insertPayload.contentType
    }
    if (input.etag !== undefined) {
      updatePayload.etag = insertPayload.etag
    }
    if (input.referenceType !== undefined) {
      updatePayload.referenceType = insertPayload.referenceType
    }
    if (input.referenceId !== undefined) {
      updatePayload.referenceId = insertPayload.referenceId
    }
    if (input.metadata !== undefined) {
      updatePayload.metadata = insertPayload.metadata
    }

    const db = executor ?? this.dbAccessor.get()
    await db
      .insert(managedStorageFileReferences)
      .values(insertPayload)
      .onConflictDoUpdate({
        target: [managedStorageFileReferences.tenantId, managedStorageFileReferences.storageKey],
        set: updatePayload,
      })
  }

  private resolveTenantId(explicitTenantId?: string | null): string {
    if (explicitTenantId) {
      return explicitTenantId
    }
    const context = requireTenantContext()
    return context.tenant.id
  }

  private normalizeStorageKey(value: string | undefined): string {
    const normalized = normalizeString(value)
    if (!normalized) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '缺少有效的 storageKey' })
    }
    return normalized.replaceAll('\\', '/').replace(LEADING_SLASHES, '')
  }
}
