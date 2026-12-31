import { Button } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'

import { ALL_COMMENTS_QUERY_KEY, CONTENT_REPORTS_QUERY_KEY, useContentReportsQuery } from '../hooks'
import { useRecordCommentsVisit } from '../last-visit-store'
import { CommentsFeed } from './CommentsFeed'
import { ReportsList } from './ReportsList'
import { TAB_CLASS } from './row-styles'

/** /comments — ?tab=reports for the Reports tab, ?filter=new for "New since last visit", ?photo=<id> for one photo. */
export function CommentsManagement() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const since = useRecordCommentsVisit()
  const reportsQuery = useContentReportsQuery()

  const tab = searchParams.get('tab') === 'reports' ? 'reports' : 'comments'
  const newOnly = searchParams.get('filter') === 'new'
  const photoId = searchParams.get('photo')
  const reportCount = reportsQuery.data?.reports.length ?? 0

  const updateParams = useCallback(
    (changes: Record<string, string | null>) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous)
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) {
              next.delete(key)
            }
            else {
              next.set(key, value)
            }
          }
          return next
        },
        { replace: true },
      )
    },
    [setSearchParams],
  )

  const handleRefresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ALL_COMMENTS_QUERY_KEY })
    void queryClient.invalidateQueries({ queryKey: CONTENT_REPORTS_QUERY_KEY })
  }, [queryClient])

  return (
    <MainPageLayout
      title={t('comments.page.title')}
      description={tab === 'reports' ? t('comments.page.reports-description') : t('comments.page.description')}
      actions={
        tab === 'comments' ? (
          <Button type="button" variant="ghost" size="sm" flat onClick={handleRefresh}>
            <RefreshCw className="mr-1.5 size-3.5" />
            {t('comments.page.refresh')}
          </Button>
        ) : null
      }
    >
      <div role="tablist" className="mb-4 flex gap-1">
        <TabButton active={tab === 'comments'} onClick={() => updateParams({ tab: null })}>
          {t('comments.tabs.comments')}
        </TabButton>
        <TabButton active={tab === 'reports'} onClick={() => updateParams({ tab: 'reports' })}>
          {reportCount > 0 ? t('comments.tabs.reports-count', { count: reportCount }) : t('comments.tabs.reports')}
        </TabButton>
      </div>

      {tab === 'reports' ? (
        <ReportsList />
      ) : (
        <CommentsFeed
          since={since}
          newOnly={newOnly}
          photoId={photoId}
          onShowAll={() => updateParams({ filter: null, photo: null })}
          onShowNew={() => updateParams({ filter: newOnly ? null : 'new' })}
          onSelectPhoto={id => updateParams({ photo: id })}
        />
      )}
    </MainPageLayout>
  )
}

function TabButton({ active, onClick, children }: { active: boolean, onClick: () => void, children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={clsxm(TAB_CLASS, active ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:text-text')}
    >
      {children}
    </button>
  )
}
