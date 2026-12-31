import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { Notice, Panel } from '~/components/ui-kit'

import { useDashboardAnalyticsQuery } from '../hooks'
import { createAnalyticsFormatters } from './analytics-format'
import { RankedPanel, StoragePanel, UploadsPanel } from './AnalyticsPanels'

/** /analytics — uploads, storage, tags and cameras, formatted in the UI language (board analytics). */
export function DashboardAnalytics() {
  const { t, i18n } = useTranslation()
  const query = useDashboardAnalyticsQuery()
  const format = useMemo(() => createAnalyticsFormatters(i18n.language || 'en'), [i18n.language])
  const data = query.data

  return (
    <MainPageLayout title={t('analytics.page.title')} description={t('analytics.page.description')}>
      {query.isError ? (
        <Notice
          tone="bad"
          title={t('analytics.error')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : !data ? (
        <div className="grid gap-4 md:grid-cols-2" aria-hidden>
          {['uploads', 'storage', 'tags', 'cameras'].map(key => (
            <Panel key={key}>
              <div className="bg-fill/30 h-4 w-24 animate-pulse rounded-full" />
              <div className="bg-fill/20 mt-4 h-40 animate-pulse rounded-lg" />
            </Panel>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <UploadsPanel points={data.uploadTrends} format={format} />
          <StoragePanel
            totalBytes={data.storageUsage.totalBytes}
            totalPhotos={data.storageUsage.totalPhotos}
            providers={data.storageUsage.providers}
            format={format}
          />
          <RankedPanel
            title={t('analytics.sections.tags.title')}
            emptyText={t('analytics.sections.tags.empty')}
            items={data.popularTags.map(entry => ({ label: entry.tag, value: entry.count }))}
            format={format}
          />
          <RankedPanel
            title={t('analytics.sections.devices.title')}
            emptyText={t('analytics.sections.devices.empty')}
            items={data.topDevices.map(entry => ({ label: entry.device, value: entry.count }))}
            format={format}
          />
        </div>
      )}
    </MainPageLayout>
  )
}
