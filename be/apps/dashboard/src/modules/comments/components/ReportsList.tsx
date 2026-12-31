import { Button, Prompt } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'

import { Notice } from '~/components/ui-kit'

import { formatShortDate } from '../format'
import { useContentReportsQuery, useResolveContentReportMutation } from '../hooks'
import type { ContentReportItem } from '../types'
import { CommentAvatar, CommentPhoto } from './CommentAvatar'

const REASON_KEYS: Record<string, I18nKeys> = {
  spam: 'comments.reports.reason.spam',
  harassment: 'comments.reports.reason.harassment',
  hate_or_violence: 'comments.reports.reason.hate-or-violence',
  sexual_content: 'comments.reports.reason.sexual-content',
  abusive_behavior: 'comments.reports.reason.abusive-behavior',
  other: 'comments.reports.reason.other',
}

/** Reports tab (board `comments-reports`): pending reports, each with Dismiss / Delete comment. */
export function ReportsList() {
  const { t } = useTranslation()
  const query = useContentReportsQuery()

  if (query.isError) {
    return (
      <Notice
        tone="bad"
        title={t('comments.reports.error')}
        onRetry={() => void query.refetch()}
        retrying={query.isRefetching}
      />
    )
  }
  if (query.isPending) {
    return <div className="bg-fill/20 h-24 animate-pulse rounded-lg" aria-hidden />
  }
  if (query.data.reports.length === 0) {
    return <p className="text-text-tertiary py-10 text-center text-sm">{t('comments.reports.empty')}</p>
  }
  return (
    <ul>
      {query.data.reports.map(report => (
        <ReportRow key={report.id} report={report} />
      ))}
    </ul>
  )
}

function ReportRow({ report }: { report: ContentReportItem }) {
  const { t, i18n } = useTranslation()
  const resolve = useResolveContentReportMutation()
  const author = report.reported?.name ?? null
  const reasonKey = REASON_KEYS[report.reason]
  const reason = reasonKey ? t(reasonKey) : report.reason
  const busy = resolve.isPending

  const handleDelete = () => {
    Prompt.prompt({
      title: t('comments.reports.delete-prompt.title'),
      description: t('comments.reports.delete-prompt.description'),
      variant: 'danger',
      onConfirmText: t('comments.reports.delete'),
      onCancelText: t('comments.delete.prompt.cancel'),
      onConfirm: () => resolve.mutateAsync({ reportId: report.id, action: 'delete-comment' }).then(() => {}),
    })
  }

  return (
    <li className="border-fill-tertiary flex items-start gap-3 border-t py-3.5 first:border-t-0">
      <CommentAvatar name={author ?? '?'} />
      <div className="min-w-0 flex-1">
        <div className="text-sm">
          <span className="text-text font-semibold">{t('comments.reports.title')}</span>
          <span className="text-text-tertiary text-xs">
            {' · '}
            {t('comments.reports.meta', { date: formatShortDate(report.createdAt, i18n.language), reason })}
          </span>
        </div>
        <div className="border-fill-tertiary bg-background text-text mt-2 rounded-lg border px-4 py-3 text-sm break-words">
          {`“${report.contentSnapshot}”`}
          {author ? <span className="text-text-secondary">{` — ${author}`}</span> : null}
        </div>
        {report.details ? <p className="text-text-secondary mt-1.5 text-xs">{report.details}</p> : null}
        {report.commentDeleted ? (
          <p className="text-text-tertiary mt-1.5 text-xs">{t('comments.reports.comment-deleted')}</p>
        ) : null}
      </div>
      {report.photo ? <CommentPhoto title={report.photo.title} thumbnailUrl={report.photo.thumbnailUrl} /> : null}
      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          flat
          disabled={busy}
          onClick={() => resolve.mutate({ reportId: report.id, action: 'dismiss' })}
        >
          {t('comments.reports.dismiss')}
        </Button>
        {report.commentDeleted ? null : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            flat
            className="bg-red/16 text-red hover:bg-red/24 dark:hover:bg-red/24"
            disabled={busy}
            onClick={handleDelete}
          >
            {t('comments.reports.delete')}
          </Button>
        )}
      </div>
    </li>
  )
}
