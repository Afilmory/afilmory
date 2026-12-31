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
    filters.push(gt(comments.createdAt, input.since))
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
