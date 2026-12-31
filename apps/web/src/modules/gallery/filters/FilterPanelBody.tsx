import { photoLoader } from '@afilmory/data'
import { clsxm } from '@afilmory/utils'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useContextPhotos } from '~/hooks/usePhotoViewer'

import { normalizeDateRange } from '../dateRangeUtils'
import { cameraName, facetCounts } from './facets'
import { useGalleryFilters } from './useGalleryFilters'

const Chip = ({
  label,
  count,
  active,
  onClick,
}: {
  label: string
  count?: number
  active: boolean
  onClick: () => void
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={clsxm(
      'flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors duration-200',
      active
        ? 'border-accent/40 bg-accent/15 text-text'
        : 'border-fill-tertiary text-text-secondary hover:bg-fill-tertiary hover:text-text',
      !active && count === 0 && 'opacity-40',
    )}
  >
    <span className="max-w-48 truncate">{label}</span>
    {count !== undefined && <span className="text-text-tertiary tabular-nums">{count}</span>}
  </button>
)

const Group = ({ title, extra, children }: { title: string, extra?: React.ReactNode, children: React.ReactNode }) => (
  <section className="flex flex-col gap-2">
    <div className="flex items-center justify-between">
      <h4 className="text-text-tertiary text-xs font-medium">{title}</h4>
      {extra}
    </div>
    <div className="flex flex-wrap gap-1.5">{children}</div>
  </section>
)

/** Facets with counts: what this gallery holds, and how many photos each choice would show. */
export const FilterPanelBody = () => {
  const { t } = useTranslation()
  const photos = useContextPhotos()
  const {
    filters,
    activeCount,
    toggleTag,
    toggleCamera,
    toggleLens,
    setTagMode,
    setMinRating,
    setDateRange,
    clearAll,
  } = useGalleryFilters()

  const counts = useMemo(() => facetCounts(photoLoader.getPhotos(), filters), [filters])
  const cameraLabels = useMemo(() => {
    const labels = new Map<string, string>()
    for (const photo of photoLoader.getPhotos()) {
      const name = cameraName(photo)
      if (name && photo.exif?.Model) {
        labels.set(name, photo.exif.Model.trim())
      }
    }
    return labels
  }, [])

  const updateDate = (key: 'from' | 'to', value: string) => {
    const next = { from: filters.dateRange?.from ?? null, to: filters.dateRange?.to ?? null, [key]: value || null }
    setDateRange(normalizeDateRange(next.from, next.to))
  }

  return (
    <div className="flex max-h-[70vh] w-full flex-col gap-5 overflow-y-auto p-4 lg:w-[380px]">
      {counts.tags.length > 0 && (
        <Group
          title={t('gallery.filter.tags')}
          extra={
            filters.tags.length > 1 && (
              <div className="flex gap-1 text-xs">
                {(['union', 'intersection'] as const).map(mode => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={filters.tagMode === mode}
                    onClick={() => setTagMode(mode)}
                    className={clsxm(
                      'rounded-full px-2 py-0.5',
                      filters.tagMode === mode ? 'bg-fill-secondary text-text' : 'text-text-tertiary',
                    )}
                  >
                    {t(mode === 'union' ? 'gallery.filter.any' : 'gallery.filter.all')}
                  </button>
                ))}
              </div>
            )
          }
        >
          {counts.tags.map(([tag, count]) => (
            <Chip
              key={tag}
              label={tag}
              count={count}
              active={filters.tags.includes(tag)}
              onClick={() => toggleTag(tag)}
            />
          ))}
        </Group>
      )}
      {counts.cameras.length > 0 && (
        <Group title={t('gallery.filter.cameras')}>
          {counts.cameras.map(([camera, count]) => (
            <Chip
              key={camera}
              label={cameraLabels.get(camera) ?? camera}
              count={count}
              active={filters.cameras.includes(camera)}
              onClick={() => toggleCamera(camera)}
            />
          ))}
        </Group>
      )}
      {counts.lenses.length > 0 && (
        <Group title={t('gallery.filter.lenses')}>
          {counts.lenses.map(([lens, count]) => (
            <Chip
              key={lens}
              label={lens}
              count={count}
              active={filters.lenses.includes(lens)}
              onClick={() => toggleLens(lens)}
            />
          ))}
        </Group>
      )}
      {counts.ratings.some(([, count]) => count > 0) && (
        <Group title={t('gallery.filter.rating')}>
          {counts.ratings.map(([rating, count]) => (
            <Chip
              key={rating}
              label={t('gallery.filter.rating-value', { rating })}
              count={count}
              active={filters.minRating === rating}
              onClick={() => setMinRating(filters.minRating === rating ? null : rating)}
            />
          ))}
        </Group>
      )}
      <Group title={t('gallery.filter.date')}>
        <label className="text-text-secondary flex items-center gap-2 text-xs">
          {t('gallery.filter.from')}
          <input
            type="date"
            value={filters.dateRange?.from ?? ''}
            onChange={event => updateDate('from', event.target.value)}
            className="bg-fill-tertiary text-text h-7 rounded-lg px-2 text-xs [color-scheme:dark]"
          />
        </label>
        <label className="text-text-secondary flex items-center gap-2 text-xs">
          {t('gallery.filter.to')}
          <input
            type="date"
            value={filters.dateRange?.to ?? ''}
            onChange={event => updateDate('to', event.target.value)}
            className="bg-fill-tertiary text-text h-7 rounded-lg px-2 text-xs [color-scheme:dark]"
          />
        </label>
      </Group>
      <footer className="border-fill-tertiary flex items-center justify-between border-t pt-3 text-sm">
        <span className="text-text-secondary tabular-nums">{t('gallery.section.count', { count: photos.length })}</span>
        <button
          type="button"
          disabled={activeCount === 0}
          onClick={clearAll}
          className="text-accent text-sm font-medium disabled:opacity-40"
        >
          {t('gallery.filter.clear')}
        </button>
      </footer>
    </div>
  )
}
