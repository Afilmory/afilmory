import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from 'sonner'

import { i18n } from '~/i18n'

import { commentsApi } from './api'
import type { NewCommentsSummary } from './last-visit'
import { summarizeNewComments } from './last-visit'
import { useCommentsLastVisit } from './last-visit-store'
import type { ContentReportAction } from './types'

export const ALL_COMMENTS_QUERY_KEY = ['comments', 'all'] as const
export const CONTENT_REPORTS_QUERY_KEY = ['content-reports', 'pending'] as const

/** One page of "new since" is enough to count and name them; a full page reads as "50+". */
const NEW_COMMENTS_PAGE_SIZE = 50

export type CommentsListFilters = {
  photoId?: string
  since?: string
}

export function useAllCommentsQuery(filters: CommentsListFilters, options?: { enabled?: boolean }) {
  return useInfiniteQuery({
    queryKey: [...ALL_COMMENTS_QUERY_KEY, 'list', filters],
    queryFn: ({ pageParam }) =>
      commentsApi.listAll({
        limit: 20,
        cursor: pageParam,
        photoId: filters.photoId,
        since: filters.since,
      }),
    getNextPageParam: lastPage => lastPage.nextCursor,
    initialPageParam: undefined as string | undefined,
    enabled: options?.enabled ?? true,
  })
}

export function useNewCommentsSinceQuery(since: string | null) {
  return useQuery({
    queryKey: [...ALL_COMMENTS_QUERY_KEY, 'since', since],
    queryFn: () => commentsApi.listAll({ since: since!, limit: NEW_COMMENTS_PAGE_SIZE }),
    enabled: Boolean(since),
    staleTime: 60 * 1000,
  })
}

/** Comments since the owner last opened Comments: for Home's "Needs you" row and the sidebar count. */
export function useNewCommentsSummary() {
  const since = useCommentsLastVisit()
  const query = useNewCommentsSinceQuery(since)
  const summary = useMemo<NewCommentsSummary | undefined>(
    () => (query.data && since ? summarizeNewComments(query.data, since) : undefined),
    [query.data, since],
  )
  return { summary, query }
}

export function useContentReportsQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: CONTENT_REPORTS_QUERY_KEY,
    queryFn: commentsApi.listPendingReports,
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  })
}

export function useDeleteCommentMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: commentsApi.delete,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ALL_COMMENTS_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: CONTENT_REPORTS_QUERY_KEY })
      toast.success(i18n.t('comments.delete.toast.success'))
    },
    onError: (error: Error) => {
      toast.error(i18n.t('comments.delete.toast.error', { message: error.message }))
    },
  })
}

export function useResolveContentReportMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: commentsApi.resolveReport,
    onSuccess: (_result, input: { reportId: string, action: ContentReportAction }) => {
      void queryClient.invalidateQueries({ queryKey: CONTENT_REPORTS_QUERY_KEY })
      if (input.action === 'delete-comment') {
        void queryClient.invalidateQueries({ queryKey: ALL_COMMENTS_QUERY_KEY })
      }
      toast.success(
        i18n.t(input.action === 'dismiss' ? 'comments.reports.toast.dismissed' : 'comments.reports.toast.deleted'),
      )
    },
    onError: (error: Error) => {
      toast.error(i18n.t('comments.reports.toast.error', { message: error.message }))
    },
  })
}
