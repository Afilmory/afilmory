import { Button } from '@afilmory/ui'
import { useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { FilterChip, Notice } from '~/components/ui-kit'

import { formatShortDate } from '../format'
import { useAllCommentsQuery, useNewCommentsSinceQuery } from '../hooks'
import type { AdminCommentItem, CommentResponseItem, UserViewModel } from '../types'
import { galleryPhotoUrl, useCurrentWorkspace } from '../workspace'
import { CommentRow } from './CommentRow'
import type { PhotoOption } from './PhotoFilterChip'
import { PhotoFilterChip } from './PhotoFilterChip'

type CommentsFeedProps = {
  /** Baseline of this visit ("New since …"); null until the user and workspace are known. */
  since: string | null
  newOnly: boolean
  photoId: string | null
  onShowAll: () => void
  onShowNew: () => void
  onSelectPhoto: (photoId: string | null) => void
}

/** Comments tab: chips All / New since last visit / Photo, then every comment newest first. */
export function CommentsFeed({ since, newOnly, photoId, onShowAll, onShowNew, onSelectPhoto }: CommentsFeedProps) {
  const { t, i18n } = useTranslation()
  const workspace = useCurrentWorkspace()
  const sinceFilter = newOnly ? (since ?? undefined) : undefined
  const query = useAllCommentsQuery(
    { photoId: photoId ?? undefined, since: sinceFilter },
    { enabled: !newOnly || Boolean(since) },
  )
  const newQuery = useNewCommentsSinceQuery(since)

  const merged = useMemo(() => {
    const comments: AdminCommentItem[] = []
    const relations: Record<string, CommentResponseItem> = {}
    const users: Record<string, UserViewModel> = {}
    for (const page of query.data?.pages ?? []) {
      comments.push(...page.comments)
      Object.assign(relations, page.relations)
      Object.assign(users, page.users)
    }
    return { comments, relations, users }
  }, [query.data])

  // Photos seen in any list so far, so the picker keeps its choices once one photo is selected.
  const seenPhotosRef = useRef(new Map<string, PhotoOption>())
  const photoOptions = useMemo(() => {
    for (const comment of merged.comments) {
      seenPhotosRef.current.set(comment.photoId, { photoId: comment.photoId, ...comment.photo })
    }
    return [...seenPhotosRef.current.values()]
  }, [merged.comments])
  const selectedPhoto = photoId
    ? (photoOptions.find(option => option.photoId === photoId) ?? { photoId, title: photoId, thumbnailUrl: null })
    : null

  const newCount = newQuery.data
    ? newQuery.data.nextCursor
      ? `${newQuery.data.comments.length}+`
      : newQuery.data.comments.length
    : undefined
  const sinceLabel = since ? formatShortDate(since, i18n.language) : null

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
        <FilterChip active={!newOnly && !photoId} onClick={onShowAll}>
          {t('comments.filters.all')}
        </FilterChip>
        {sinceLabel ? (
          <FilterChip active={newOnly} count={newCount} onClick={onShowNew}>
            {t('comments.filters.new', { date: sinceLabel })}
          </FilterChip>
        ) : null}
        <PhotoFilterChip options={photoOptions} selected={selectedPhoto} onSelect={onSelectPhoto} />
      </div>

      {query.isError ? (
        <Notice
          tone="bad"
          className="mt-3"
          title={t('comments.error.load')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : query.isPending ? (
        <CommentsSkeleton />
      ) : merged.comments.length === 0 ? (
        <p className="text-text-tertiary py-10 text-center text-sm">
          {newOnly && sinceLabel
            ? t('comments.empty-new', { date: sinceLabel })
            : photoId
              ? t('comments.empty-photo')
              : t('comments.empty')}
        </p>
      ) : (
        <>
          <ul>
            {merged.comments.map((comment) => {
              const parent = comment.parentId ? merged.relations[comment.parentId] : undefined
              return (
                <CommentRow
                  key={comment.id}
                  comment={comment}
                  user={merged.users[comment.userId]}
                  parentUser={parent ? merged.users[parent.userId] : undefined}
                  photoUrl={galleryPhotoUrl(workspace?.slug, comment.photoId)}
                />
              )
            })}
          </ul>
          {query.hasNextPage ? (
            <div className="flex justify-center pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {t('comments.list.loadMore')}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}

function CommentsSkeleton() {
  return (
    <ul aria-hidden>
      {['a', 'b', 'c'].map(key => (
        <li key={key} className="border-fill-tertiary flex items-start gap-3 border-t py-3.5 first:border-t-0">
          <span className="bg-fill/30 size-7 shrink-0 animate-pulse rounded-full" />
          <span className="flex-1 space-y-2">
            <span className="bg-fill/30 block h-3.5 w-32 animate-pulse rounded-full" />
            <span className="bg-fill/20 block h-3.5 w-3/4 animate-pulse rounded-full" />
          </span>
        </li>
      ))}
    </ul>
  )
}
