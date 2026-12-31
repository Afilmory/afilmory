import { photoLoader } from '@afilmory/data'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { ApertureArt } from '~/components/common/ApertureArt'
import { useContextPhotos } from '~/hooks/usePhotoViewer'

import { summarizeSpan } from '../opening/pick-opening'
import { toIntlLocale } from '../sections/section-title'
import { cameraLabel, cameraModelLabels } from './camera-labels'
import { useGalleryFilters } from './useGalleryFilters'

/** In place of the opening frame while filters are on: what this set is, how big, and how to undo it. */
export const FilterTitle = () => {
  const { t, i18n } = useTranslation()
  const photos = useContextPhotos()
  const { filters, toggleTag, toggleCamera, toggleLens, setMinRating, setDateRange, clearAll } = useGalleryFilters()

  const cameraLabels = useMemo(() => cameraModelLabels(photoLoader.getPhotos()), [])

  const parts = useMemo(() => {
    const items: { key: string, label: string, remove: () => void }[] = []
    for (const tag of filters.tags) {
      items.push({ key: `t:${tag}`, label: tag, remove: () => toggleTag(tag) })
    }
    for (const camera of filters.cameras) {
      items.push({ key: `c:${camera}`, label: cameraLabel(cameraLabels, camera), remove: () => toggleCamera(camera) })
    }
    for (const lens of filters.lenses) {
      items.push({ key: `l:${lens}`, label: lens, remove: () => toggleLens(lens) })
    }
    if (filters.minRating !== null) {
      items.push({
        key: 'r',
        label: t('gallery.filter.rating-value', { rating: filters.minRating }),
        remove: () => setMinRating(null),
      })
    }
    if (filters.dateRange) {
      const label = [filters.dateRange.from, filters.dateRange.to].map(value => value ?? '…').join(' – ')
      items.push({ key: 'd', label, remove: () => setDateRange(null) })
    }
    return items
  }, [filters, t, cameraLabels, toggleTag, toggleCamera, toggleLens, setMinRating, setDateRange])

  const span = useMemo(() => summarizeSpan(photos), [photos])
  const spanText = span
    ? new Intl.DateTimeFormat(toIntlLocale(i18n.language), {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).formatRange(span.start, span.end)
    : null
  const separator = filters.tagMode === 'intersection' ? ' + ' : ' · '

  return (
    <section className="flex flex-col gap-3 px-5 pt-20 pb-6 lg:px-10 lg:pt-24">
      <h1 className="text-text text-3xl font-semibold tracking-tight lg:text-4xl">
        {parts.map(part => part.label).join(separator)}
      </h1>
      <p className="text-text-secondary text-sm">
        {photos.length > 0
          ? [t('gallery.section.count', { count: photos.length }), spanText].filter(Boolean).join(' · ')
          : t('gallery.filter.empty')}
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {parts.map(part => (
          <button
            key={part.key}
            type="button"
            onClick={part.remove}
            className="border-fill-tertiary text-text-secondary hover:text-text flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs"
          >
            {part.label}
            <i className="i-mingcute-close-line" aria-label={t('gallery.filter.remove')} />
          </button>
        ))}
        <button type="button" onClick={clearAll} className="text-accent ml-1 text-xs font-medium">
          {t('gallery.filter.clear')}
        </button>
      </div>
      {photos.length === 0 && (
        <div className="flex justify-center py-12 lg:py-16">
          <ApertureArt variant="narrow" />
        </div>
      )}
    </section>
  )
}
