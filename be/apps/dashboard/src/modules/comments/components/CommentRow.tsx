import { Prompt } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { ArrowUpRight, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { formatCommentTime } from '../format'
import { useDeleteCommentMutation } from '../hooks'
import type { AdminCommentItem, UserViewModel } from '../types'
import { CommentAvatar, CommentPhoto } from './CommentAvatar'
import { ICON_ACTION_CLASS } from './row-styles'

type CommentRowProps = {
  comment: AdminCommentItem
  user: UserViewModel | undefined
  parentUser: UserViewModel | undefined
  photoUrl: string
}

/** One comment (board `comments`): author, time, text, reactions, the photo it is on, open + delete always visible. */
export function CommentRow({ comment, user, parentUser, photoUrl }: CommentRowProps) {
  const { t, i18n } = useTranslation()
  const deleteMutation = useDeleteCommentMutation()
  const name = user?.name ?? t('comments.item.unknown-author')
  const reactions = Object.entries(comment.reactionCounts).filter(([, count]) => count > 0)

  const handleDelete = () => {
    Prompt.prompt({
      title: t('comments.delete.prompt.title'),
      description: t('comments.delete.prompt.description', { photo: comment.photo.title }),
      variant: 'danger',
      onConfirmText: t('comments.delete.prompt.confirm'),
      onCancelText: t('comments.delete.prompt.cancel'),
      onConfirm: () => deleteMutation.mutateAsync(comment.id).then(() => {}),
    })
  }

  return (
    <li className="border-fill-tertiary flex items-start gap-3 border-t py-3.5 first:border-t-0">
      <CommentAvatar name={name} image={user?.image} />
      <div className="min-w-0 flex-1">
        <div className="text-sm">
          <span className="text-text font-semibold">{name}</span>
          <span className="text-text-tertiary text-xs">
            {' · '}
            <time dateTime={comment.createdAt}>{formatCommentTime(comment.createdAt, i18n.language)}</time>
          </span>
        </div>
        <p className="text-text mt-0.5 text-sm break-words whitespace-pre-line">
          {parentUser ? (
            <span className="text-text-secondary">
              {t('comments.item.repliedTo', { name: parentUser.name })}
              {' · '}
            </span>
          ) : null}
          {comment.content}
        </p>
        {reactions.length > 0 ? (
          <div className="text-text-tertiary mt-1 flex flex-wrap gap-2 text-xs">
            {reactions.map(([reaction, count]) => (
              <span key={reaction}>{`${reaction} ${count}`}</span>
            ))}
          </div>
        ) : null}
      </div>
      <CommentPhoto title={comment.photo.title} thumbnailUrl={comment.photo.thumbnailUrl} />
      <div className="flex shrink-0 items-center gap-1">
        <a
          href={photoUrl}
          target="_blank"
          rel="noreferrer"
          className={ICON_ACTION_CLASS}
          title={t('comments.item.openPhoto')}
          aria-label={t('comments.item.openPhoto')}
        >
          <ArrowUpRight className="size-3.5" />
        </a>
        <button
          type="button"
          className={clsxm(ICON_ACTION_CLASS, 'hover:text-red')}
          title={t('comments.delete.title')}
          aria-label={t('comments.delete.title')}
          disabled={deleteMutation.isPending}
          onClick={handleDelete}
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  )
}
