export interface UserViewModel {
  id: string
  name: string
  image: string | null
}

/** Title and thumbnail of the photo a comment (or report) is on; title falls back to the photo id. */
export interface CommentPhotoPreview {
  title: string
  thumbnailUrl: string | null
}

export interface CommentResponseItem {
  id: string
  photoId: string
  parentId: string | null
  userId: string
  content: string
  createdAt: string
  updatedAt: string
  reactionCounts: Record<string, number>
  viewerReactions: string[]
}

/** GET /comments/all item: newest first, with the photo it is on. */
export interface AdminCommentItem extends CommentResponseItem {
  photo: CommentPhotoPreview
}

export interface AdminCommentsListResponse {
  comments: AdminCommentItem[]
  relations: Record<string, CommentResponseItem>
  users: Record<string, UserViewModel>
  nextCursor: string | null
}

export interface ListAllCommentsQueryDto {
  limit?: number
  cursor?: string
  photoId?: string
  /** ISO time: only comments created after it. */
  since?: string
}

export type ContentReportReason
  = 'spam' | 'harassment' | 'hate_or_violence' | 'sexual_content' | 'abusive_behavior' | 'other'

export type ContentReportAction = 'dismiss' | 'delete-comment'

/** GET /content-reports?status=pending item. */
export interface ContentReportItem {
  id: string
  status: 'pending' | 'reviewed' | 'dismissed' | 'actioned'
  reason: ContentReportReason | string
  details: string | null
  /** The comment as it read when it was reported. */
  contentSnapshot: string
  createdAt: string
  commentId: string | null
  commentDeleted: boolean
  photoId: string | null
  photo: CommentPhotoPreview | null
  reporter: { id: string, name: string } | null
  reported: { id: string, name: string } | null
}
