import { authUsers, comments, contentReports } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { BizException, ErrorCode } from '@core/errors'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import type { CommentPhotoPreview } from './comment-admin-list'
import { loadCommentPhotoPreviews, toUtcIso } from './comment-admin-list'
import type { CONTENT_REPORT_STATUSES, ContentReportAction } from './content-report.dto'

type ContentReportStatus = (typeof CONTENT_REPORT_STATUSES)[number]

const RESOLVED_STATUS: Record<ContentReportAction, Extract<ContentReportStatus, 'dismissed' | 'actioned'>> = {
  'dismiss': 'dismissed',
  'delete-comment': 'actioned',
}

interface ReportUser {
  id: string
  name: string
}

export interface ContentReportItem {
  id: string
  status: ContentReportStatus
  reason: string
  details: string | null
  /** The comment as it read when it was reported; it may have been edited or deleted since. */
  contentSnapshot: string
  createdAt: string
  commentId: string | null
  commentDeleted: boolean
  photoId: string | null
  photo: CommentPhotoPreview | null
  reporter: ReportUser | null
  reported: ReportUser | null
}

@injectable()
export class ContentReportService {
  constructor(private readonly dbAccessor: DbAccessor) {}

  async list(tenantId: string, query: { status: ContentReportStatus, limit: number }): Promise<ContentReportItem[]> {
    const db = this.dbAccessor.get()
    const rows = await db
      .select({
        id: contentReports.id,
        status: contentReports.status,
        reason: contentReports.reason,
        details: contentReports.details,
        contentSnapshot: contentReports.contentSnapshot,
        createdAt: contentReports.createdAt,
        commentId: contentReports.commentId,
        reporterUserId: contentReports.reporterUserId,
        reportedUserId: contentReports.reportedUserId,
        photoId: comments.photoId,
        commentDeletedAt: comments.deletedAt,
      })
      .from(contentReports)
      .leftJoin(comments, eq(comments.id, contentReports.commentId))
      .where(and(eq(contentReports.tenantId, tenantId), eq(contentReports.status, query.status)))
      .orderBy(desc(contentReports.createdAt), desc(contentReports.id))
      .limit(query.limit)

    const userIds = [...new Set(rows.flatMap(row => [row.reporterUserId, row.reportedUserId]))]
    const [users, photos] = await Promise.all([
      this.loadUsers(userIds),
      loadCommentPhotoPreviews(
        db,
        tenantId,
        rows.flatMap(row => (row.photoId ? [row.photoId] : [])),
      ),
    ])
    const usersById = new Map(users.map(user => [user.id, user]))

    return rows.map(row => ({
      id: row.id,
      status: row.status,
      reason: row.reason,
      details: row.details,
      contentSnapshot: row.contentSnapshot,
      createdAt: toUtcIso(row.createdAt),
      commentId: row.commentId,
      commentDeleted: !row.photoId || row.commentDeletedAt !== null,
      photoId: row.photoId,
      photo: row.photoId ? (photos.get(row.photoId) ?? { title: row.photoId, thumbnailUrl: null }) : null,
      reporter: usersById.get(row.reporterUserId) ?? null,
      reported: usersById.get(row.reportedUserId) ?? null,
    }))
  }

  private async loadUsers(userIds: string[]): Promise<ReportUser[]> {
    if (userIds.length === 0) {
      return []
    }
    return await this.dbAccessor
      .get()
      .select({ id: authUsers.id, name: authUsers.name })
      .from(authUsers)
      .where(inArray(authUsers.id, userIds))
  }

  /**
   * Dismiss leaves the comment up; delete-comment soft-deletes it the way an admin delete does and closes
   * every pending report on that comment, since there is nothing left for them to review.
   */
  async resolve(
    tenantId: string,
    reportId: string,
    action: ContentReportAction,
  ): Promise<{ id: string, status: ContentReportStatus }> {
    const status = RESOLVED_STATUS[action]
    const db = this.dbAccessor.get()

    return await db.transaction(async (tx) => {
      const [report] = await tx
        .select({ id: contentReports.id, commentId: contentReports.commentId, status: contentReports.status })
        .from(contentReports)
        .where(and(eq(contentReports.id, reportId), eq(contentReports.tenantId, tenantId)))
        .limit(1)

      if (!report) {
        throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: 'Report not found.' })
      }
      if (report.status !== 'pending') {
        throw new BizException(ErrorCode.COMMON_CONFLICT, { message: 'This report has already been resolved.' })
      }

      const now = new Date().toISOString()
      if (action === 'delete-comment' && report.commentId) {
        await tx
          .update(comments)
          .set({ status: 'hidden', deletedAt: now })
          .where(and(eq(comments.id, report.commentId), eq(comments.tenantId, tenantId), isNull(comments.deletedAt)))

        await tx
          .update(contentReports)
          .set({ status, updatedAt: now })
          .where(
            and(
              eq(contentReports.tenantId, tenantId),
              eq(contentReports.commentId, report.commentId),
              eq(contentReports.status, 'pending'),
            ),
          )
      }
      else {
        await tx
          .update(contentReports)
          .set({ status, updatedAt: now })
          .where(and(eq(contentReports.id, report.id), eq(contentReports.tenantId, tenantId)))
      }

      return { id: report.id, status }
    })
  }
}
