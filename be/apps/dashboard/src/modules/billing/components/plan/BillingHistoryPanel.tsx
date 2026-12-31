import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Notice, Panel } from '~/components/ui-kit'
import { parseServerDate } from '~/lib/server-date'

import { useBillingUsageQuery } from '../../hooks'
import { describeUsageEvent } from '../../usage-history'

const VISIBLE_ROWS = 8

/** What changed the workspace's usage, newest first: uploads, imports, deletions. */
export function BillingHistoryPanel() {
  const { t, i18n } = useTranslation()
  const { data, isLoading, isError, refetch, isFetching } = useBillingUsageQuery()
  const dateFormatter = useMemo(
    () => new Intl.DateTimeFormat(i18n.language ?? 'en', { month: 'short', day: 'numeric' }),
    [i18n.language],
  )

  const rows = (data?.events ?? [])
    .flatMap((event) => {
      const described = describeUsageEvent(event)
      return described ? [{ event, described }] : []
    })
    .slice(0, VISIBLE_ROWS)

  return (
    <Panel title={t('plan.history.title')}>
      {isLoading ? (
        <div className="space-y-2">
          {['a', 'b', 'c'].map(key => (
            <div key={key} className="bg-fill/30 h-4 animate-pulse rounded" />
          ))}
        </div>
      ) : isError ? (
        <Notice tone="bad" title={t('plan.history.error')} onRetry={() => refetch()} retrying={isFetching} />
      ) : rows.length === 0 ? (
        <p className="text-text-tertiary text-xs">{t('plan.history.empty')}</p>
      ) : (
        <ul className="divide-separator flex flex-col divide-y">
          {rows.map(({ event, described }) => (
            <li key={event.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="text-text-tertiary w-[52px] shrink-0 text-xs">
                {dateFormatter.format(parseServerDate(event.occurredAt))}
              </span>
              <span className="text-text min-w-0 text-xs">
                {[
                  t(described.key, described.values),
                  ...(described.parts ?? []).map(part => t(part.key, part.values)),
                ].join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
