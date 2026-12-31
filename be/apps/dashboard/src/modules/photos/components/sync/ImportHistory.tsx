import { useTranslation } from 'react-i18next'

import { Notice } from '~/components/ui-kit/Notice'
import { StatusBadge } from '~/components/ui-kit/StatusBadge'
import { getRequestErrorMessage } from '~/lib/errors'

import { usePhotoSyncRunsQuery } from '../../hooks'
import { summarizeImportRun } from './import-preview'
import { useImportRunLine } from './use-import-run-line'

/** Live import runs from GET /data-sync/runs (previews wrote nothing and are left out). */
export function ImportHistory() {
  const { t, i18n } = useTranslation()
  const runsQuery = usePhotoSyncRunsQuery()
  const lineOf = useImportRunLine()
  const runs = (runsQuery.data ?? []).filter(run => !run.dryRun)

  return (
    <div>
      <div className="text-text mb-1 text-sm font-medium">{t('photos.import.history.title')}</div>
      {runsQuery.isLoading ? (
        <div className="space-y-2 py-1">
          {['a', 'b', 'c'].map(key => (
            <div key={key} className="bg-fill/40 h-5 animate-pulse rounded" />
          ))}
        </div>
      ) : runsQuery.isError ? (
        <Notice
          tone="bad"
          title={t('photos.import.history.error')}
          onRetry={() => void runsQuery.refetch()}
          retrying={runsQuery.isRefetching}
        >
          {getRequestErrorMessage(runsQuery.error)}
        </Notice>
      ) : runs.length === 0 ? (
        <p className="text-text-tertiary py-1 text-xs">{t('photos.import.history.empty')}</p>
      ) : (
        <ul className="divide-separator divide-y">
          {runs.map((run) => {
            const { tone } = summarizeImportRun(run)
            return (
              <li key={run.id} className="flex items-center gap-3 py-2.5">
                <span className="text-text-tertiary w-14 shrink-0 text-xs">
                  {new Date(run.completedAt).toLocaleDateString(i18n.language, { month: 'short', day: 'numeric' })}
                </span>
                <span className="text-text min-w-0 flex-1 text-xs">{lineOf(run.summary)}</span>
                <StatusBadge tone={tone}>{t('photos.import.history.done')}</StatusBadge>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
