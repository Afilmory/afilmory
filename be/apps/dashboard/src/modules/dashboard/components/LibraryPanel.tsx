import { useTranslation } from 'react-i18next'

import { Notice, Panel } from '~/components/ui-kit'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import { useDashboardOverviewQuery } from '../hooks'
import { useHomeFormatters } from '../use-home-data'

/** Photos, this month against last month, storage used; an error notice instead of zeros when it fails (D5). */
export function LibraryPanel() {
  const { t, i18n } = useTranslation()
  const format = useHomeFormatters()
  const query = useDashboardOverviewQuery()
  const stats = query.data?.stats

  const now = new Date()
  const lastMonth = new Intl.DateTimeFormat(i18n.language || 'en', { month: 'long' }).format(
    new Date(now.getFullYear(), now.getMonth() - 1, 1),
  )

  let monthCaption: string | null = null
  if (stats) {
    const delta = stats.thisMonthUploads - stats.previousMonthUploads
    monthCaption
      = delta > 0
        ? t('dashboard.home.library.month-more', { value: format.number(delta), month: lastMonth })
        : delta < 0
          ? t('dashboard.home.library.month-less', { value: format.number(-delta), month: lastMonth })
          : t('dashboard.home.library.month-same', { month: lastMonth })
  }

  return (
    <Panel title={t('dashboard.home.library.title')} className="px-5 py-4">
      {query.isError ? (
        <Notice
          tone="bad"
          title={t('dashboard.home.library.error')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : (
        <div className="grid grid-cols-3 gap-4">
          <Stat label={t('dashboard.home.library.photos')} value={stats ? format.number(stats.totalPhotos) : null} />
          <Stat
            label={t('dashboard.home.library.month')}
            value={stats ? format.number(stats.thisMonthUploads) : null}
            caption={monthCaption}
          />
          <Stat
            label={t('dashboard.home.library.storage')}
            value={stats ? (stats.totalStorageBytes > 0 ? formatBytes(stats.totalStorageBytes) : '0 B') : null}
          />
        </div>
      )}
    </Panel>
  )
}

function Stat({ label, value, caption }: { label: string, value: string | null, caption?: string | null }) {
  return (
    <div className="min-w-0">
      <div className="text-text-secondary text-xs">{label}</div>
      {value === null ? (
        <div className="bg-fill/30 mt-1.5 h-7 w-16 animate-pulse rounded" aria-hidden />
      ) : (
        <div className="text-text mt-0.5 text-2xl font-semibold tabular-nums">{value}</div>
      )}
      {caption ? <div className="text-text-tertiary mt-0.5 text-xs">{caption}</div> : null}
    </div>
  )
}
