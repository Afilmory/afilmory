import type { Comment, CommentUser } from '~/lib/api/comments'

export interface CommentAuthorLabels {
  you: string
  user: (shortId: string) => string
  anonymous: string
}

/** The display name of whoever wrote `comment`, looked up by its own author. */
export function resolveCommentAuthorName(
  comment: Pick<Comment, 'userId'>,
  users: Record<string, CommentUser>,
  sessionUserId: string | null | undefined,
  labels: CommentAuthorLabels,
): string {
  if (sessionUserId && comment.userId === sessionUserId) {
    return labels.you
  }
  const name = users[comment.userId]?.name
  if (name) {
    return name
  }
  return comment.userId ? labels.user(comment.userId.slice(-6)) : labels.anonymous
}
