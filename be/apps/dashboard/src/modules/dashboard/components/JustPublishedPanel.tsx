import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { resolveGalleryUrl } from '~/components/common/workspace-links'
import { Notice, Panel } from '~/components/ui-kit'
import { galleryPhotoUrl, useCurrentWorkspace } from '~/modules/comments/workspace'

import { useDashboardOverviewQuery } from '../hooks'
import { useHomeFormatters } from '../use-home-data'

const TILE_COUNT = 6

/** The latest six photos, each opening on the gallery (board home "Just published"). */
export function JustPublishedPanel() {
  const { t } = useTranslation()
  const format = useHomeFormatters()
  const workspace = useCurrentWorkspace()
  const query = useDashboardOverviewQuery()
  const photos = query.data?.recentActivity.slice(0, TILE_COUNT) ?? []
  const latest = photos[0]

  return (
    <Panel
      title={t('dashboard.home.published.title')}
      description={latest ? t('dashboard.home.published.latest', { date: format.date(latest.createdAt) }) : undefined}
      actions={(
        <a
          href={resolveGalleryUrl(workspace?.slug)}
          target="_blank"
          rel="noreferrer"
          className="text-accent inline-flex items-center gap-1 text-sm font-medium hover:opacity-80"
        >
          {t('dashboard.home.published.view')}
          <ArrowUpRight className="size-3.5" />
        </a>
      )}
      className="px-5 py-4"
    >
      {query.isError ? (
        <Notice
          tone="bad"
          title={t('dashboard.home.published.error')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : query.isPending ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-hidden>
          {Array.from({ length: TILE_COUNT }, (_, index) => (
            <div key={index} className="bg-fill/30 h-[84px] animate-pulse rounded-lg" />
          ))}
        </div>
      ) : photos.length === 0 ? (
        <p className="text-text-secondary text-sm">{t('dashboard.home.published.empty')}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {photos.map(photo => (
            <a
              key={photo.id}
              href={galleryPhotoUrl(workspace?.slug, photo.photoId)}
              target="_blank"
              rel="noreferrer"
              title={photo.title}
              className="bg-fill block h-[84px] overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {photo.previewUrl ? (
                <img src={photo.previewUrl} alt={photo.title} loading="lazy" className="size-full object-cover" />
              ) : null}
            </a>
          ))}
        </div>
      )}
    </Panel>
  )
}
