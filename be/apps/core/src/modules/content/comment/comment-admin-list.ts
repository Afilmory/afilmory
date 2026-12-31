import type { PhotoAssetManifest } from '@afilmory/db'
import { comments, photoAssets } from '@afilmory/db'
import type { DrizzleDb } from '@core/database/tokens'
import type { SQL } from 'drizzle-orm'
import { and, desc, eq, gt, inArray, isNull, lt, or } from 'drizzle-orm'

export interface AdminCommentListInput {
  tenantId: string
  photoId?: string
  status?: 'approved' | 'pending' | 'hidden' | 'rejected'
  /** ISO time: only comments created after it ("new since last visit"). */
  since?: string
  /** The last comment of the previous page; the next page holds older comments. */
  anchor?: { id: string, createdAt: string }
}

export interface CommentPhotoPreview {
  title: string
  thumbnailUrl: string | null
}

/** Newest first, so a workspace admin sees what just arrived; id breaks ties between equal timestamps. */
export function adminCommentListOrder(): SQL[] {
  return [desc(comments.createdAt), desc(comments.id)]
}

export function adminCommentListWhere(input: AdminCommentListInput): SQL {
  const filters: (SQL | undefined)[] = [eq(comments.tenantId, input.tenantId), isNull(comments.deletedAt)]

  if (input.photoId) {
    filters.push(eq(comments.photoId, input.photoId))
  }
  if (input.status) {
    filters.push(eq(comments.status, input.status))
  }
  if (input.since) {
    filters.push(gt(comments.createdAt, sinceAsUtc(input.since)))
  }
  if (input.anchor) {
    filters.push(
      or(
        lt(comments.createdAt, input.anchor.createdAt),
        and(eq(comments.createdAt, input.anchor.createdAt), lt(comments.id, input.anchor.id)),
      ),
    )
  }

  return and(...filters)!
}

const NAIVE_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d+))?$/

/**
 * Columns are `timestamp` without a zone holding UTC, and the driver hands them back as "2026-12-31 09:58:19.935",
 * which a browser reads as local time. The dashboard endpoints return ISO with Z instead; anything that is not a time
 * is returned as it is.
 */
export function toUtcIso(value: string): string {
  const naive = NAIVE_TIMESTAMP.exec(value.trim())
  const date = naive
    ? new Date(`${naive[1]}T${naive[2]}${naive[3] ? `.${naive[3].slice(0, 3).padEnd(3, '0')}` : ''}Z`)
    : new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toISOString()
}

/** createdAt / updatedAt of a comment row as ISO with Z (see toUtcIso). */
export function withUtcTimes<T extends { createdAt: string, updatedAt: string }>(item: T): T {
  return { ...item, createdAt: toUtcIso(item.createdAt), updatedAt: toUtcIso(item.updatedAt) }
}

/** Postgres drops the offset when it compares an ISO string with a zone-less column, so compare in UTC. */
function sinceAsUtc(since: string): string {
  const date = new Date(since)
  return Number.isNaN(date.getTime()) ? since : date.toISOString()
}

export function toCommentPhotoPreview(
  photoId: string,
  manifest: PhotoAssetManifest | null | undefined,
): CommentPhotoPreview {
  const data = manifest?.data
  return {
    title: data?.title?.trim() || photoId,
    thumbnailUrl: data?.thumbnailUrl || null,
  }
}

/** Title and thumbnail of each photo the comments (or reports) point at, keyed by photo id. */
export async function loadCommentPhotoPreviews(
  db: DrizzleDb,
  tenantId: string,
  photoIds: string[],
): Promise<Map<string, CommentPhotoPreview>> {
  const previews = new Map<string, CommentPhotoPreview>()
  const uniquePhotoIds = [...new Set(photoIds)]
  if (uniquePhotoIds.length === 0) {
    return previews
  }

  const rows = await db
    .select({ photoId: photoAssets.photoId, manifest: photoAssets.manifest })
    .from(photoAssets)
    .where(and(eq(photoAssets.tenantId, tenantId), inArray(photoAssets.photoId, uniquePhotoIds)))

  for (const row of rows) {
    previews.set(row.photoId, toCommentPhotoPreview(row.photoId, row.manifest))
  }
  return previews
}
