import { clsxm } from '@afilmory/utils'
import { useTranslation } from 'react-i18next'

import { Panel } from '~/components/ui-kit'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import type { StorageProviderUsage, UploadTrendPoint } from '../types'
import type { AnalyticsFormatters } from './analytics-format'

function bytesLabel(bytes: number) {
  return bytes > 0 ? formatBytes(bytes) : '0 B'
}

/** Uploads per month for the last 12 months; the current month in accent (board analytics). */
export function UploadsPanel({ points, format }: { points: UploadTrendPoint[], format: AnalyticsFormatters }) {
  const { t } = useTranslation()
  const total = points.reduce((sum, point) => sum + point.uploads, 0)
  const busiest = points.reduce<UploadTrendPoint | null>(
    (best, point) => (point.uploads > (best?.uploads ?? 0) ? point : best),
    null,
  )
  const max = busiest?.uploads ?? 0

  return (
    <Panel
      title={t('analytics.sections.upload.title')}
      description={
        busiest
          ? t('analytics.sections.upload.summary', {
              total: format.number(total),
              month: format.fullMonth(busiest.month),
              busiest: format.number(busiest.uploads),
            })
          : undefined
      }
    >
      {total === 0 ? (
        <p className="text-text-tertiary mt-4 text-sm">{t('analytics.sections.upload.empty')}</p>
      ) : (
        <div className="mt-4 flex h-[180px] items-end gap-1.5 sm:gap-2.5">
          {points.map((point, index) => {
            const isCurrent = index === points.length - 1
            const height = max === 0 ? 0 : Math.max((point.uploads / max) * 140, point.uploads > 0 ? 4 : 0)
            return (
              <div
                key={point.month}
                className="flex min-w-0 flex-1 flex-col items-center"
                title={t('analytics.sections.upload.tooltip', {
                  month: format.fullMonth(point.month),
                  value: format.number(point.uploads),
                })}
              >
                <div
                  className={clsxm('w-full rounded-t', isCurrent ? 'bg-accent' : 'bg-fill-tertiary')}
                  style={{ height }}
                />
                <span className="text-text-tertiary mt-1 text-xs">{format.shortMonth(point.month)}</span>
              </div>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

/** Bytes and photos per storage provider. */
export function StoragePanel({
  totalBytes,
  totalPhotos,
  providers,
  format,
}: {
  totalBytes: number
  totalPhotos: number
  providers: StorageProviderUsage[]
  format: AnalyticsFormatters
}) {
  const { t } = useTranslation()
  return (
    <Panel
      title={t('analytics.sections.storage.title')}
      description={t('analytics.sections.storage.summary', {
        size: bytesLabel(totalBytes),
        count: totalPhotos,
        value: format.number(totalPhotos),
      })}
    >
      {providers.length === 0 ? (
        <p className="text-text-tertiary mt-4 text-sm">{t('analytics.sections.storage.empty')}</p>
      ) : (
        <div className="mt-4 space-y-4">
          {providers.map((provider) => {
            const share = totalBytes > 0 ? provider.bytes / totalBytes : 0
            return (
              <div key={provider.provider}>
                <div className="text-text-secondary flex items-center justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate">{provider.provider}</span>
                  <span className="shrink-0 tabular-nums">
                    {t('analytics.sections.storage.provider-line', {
                      size: bytesLabel(provider.bytes),
                      count: provider.photoCount,
                      value: format.number(provider.photoCount),
                    })}
                  </span>
                </div>
                <div className="bg-fill-secondary mt-2 h-1.5 overflow-hidden rounded-full">
                  <div
                    className="bg-text-secondary h-full rounded-full"
                    style={{ width: `${Math.round(share * 100)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Panel>
  )
}

/** Numbered top list (tags, cameras). */
export function RankedPanel({
  title,
  emptyText,
  items,
  format,
}: {
  title: string
  emptyText: string
  items: Array<{ label: string, value: number }>
  format: AnalyticsFormatters
}) {
  return (
    <Panel title={title}>
      {items.length === 0 ? (
        <p className="text-text-tertiary mt-1 text-sm">{emptyText}</p>
      ) : (
        <ol>
          {items.map((item, index) => (
            <li
              key={item.label}
              className="border-fill-tertiary flex items-center gap-3 border-t py-2.5 text-sm first:border-t-0"
            >
              <span className="text-text-tertiary w-4 shrink-0 text-xs tabular-nums">{index + 1}</span>
              <span className="text-text min-w-0 flex-1 truncate">{item.label}</span>
              <span className="text-text-secondary shrink-0 tabular-nums">{format.number(item.value)}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
