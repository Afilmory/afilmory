import { photoLoader } from '@afilmory/data'
import { Thumbhash } from '@afilmory/ui'
import { getViewerTransitionTriggerProps } from '@afilmory/viewer-motion'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { siteConfig } from '~/config'
import { useMobile } from '~/hooks/useMobile'
import { useContextPhotos, usePhotoViewer } from '~/hooks/usePhotoViewer'
import { photoTextAccentOrNull } from '~/lib/accent-hue'
import { deriveAccentFromSources } from '~/lib/color'
import { convertPhotosToMarkersFromEXIF } from '~/lib/map-utils'
import type { PhotoManifest } from '~/types/photo'

import { formatPhotoCaption } from '../../viewer/photo-caption'
import { toIntlLocale } from '../sections/section-title'
import { OPENING_ORIGINAL_BUDGET, openingOriginalUrl, preferSharpOpening } from './opening-source'
import { countPlaces, openingPool, summarizeSpan } from './pick-opening'

// One pick per page load: going to a photo and back must not change the opening.
let openingPick: PhotoManifest | null | undefined

const useOpeningPhoto = (isMobile: boolean) => {
  const [photo] = useState(() => {
    if (openingPick === undefined) {
      const pool = preferSharpOpening(openingPool(photoLoader.getPhotos(), !isMobile), budgetFor(isMobile))
      openingPick = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null
    }
    return openingPick
  })
  return photo
}

const budgetFor = (isMobile: boolean) => (isMobile ? OPENING_ORIGINAL_BUDGET.mobile : OPENING_ORIGINAL_BUDGET.desktop)

/** Data Saver on: stay on the thumbnail. */
const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true

const useGallerySummary = () => {
  const [summary] = useState(() => {
    const photos = photoLoader.getPhotos()
    const markers = convertPhotosToMarkersFromEXIF(photos)
    return {
      count: photos.length,
      span: summarizeSpan(photos),
      places: countPlaces(
        markers.map(marker => ({
          latitude: marker.latitude,
          longitude: marker.longitude,
          city: marker.photo.location?.city,
        })),
      ),
    }
  })
  return summary
}

/** The home page takes its accent from the opening photo; the site accent stays when the photo has none. */
const usePhotoAccent = (photo: PhotoManifest | null) => {
  useEffect(() => {
    if (!photo) {
      return
    }
    let cancelled = false
    deriveAccentFromSources({ thumbHash: photo.thumbHash, thumbnailUrl: photo.thumbnailUrl })
      .then((color) => {
        const accent = photoTextAccentOrNull(color)
        if (!cancelled && accent) {
          document.documentElement.style.setProperty('--color-accent', accent)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [photo])
}

/** How tall the print hangs: bounded by the viewport height and by the width left beside (or, on phones, around) it. */
const printHeight = (aspectRatio: number, isMobile: boolean) =>
  isMobile
    ? `min(56svh, calc((100vw - 2.5rem) / ${aspectRatio}))`
    : `min(62svh, 620px, calc((100vw - 32rem) / ${aspectRatio}))`

/** The first screen of the gallery: one photo hung at its own proportions, beside what this gallery holds. */
export const OpeningFrame = () => {
  const { t, i18n } = useTranslation()
  const isMobile = useMobile()
  const photo = useOpeningPhoto(isMobile)
  const summary = useGallerySummary()
  const photos = useContextPhotos()
  const viewer = usePhotoViewer()
  const [loaded, setLoaded] = useState(false)
  const [sharpLoaded, setSharpLoaded] = useState(false)
  usePhotoAccent(photo)

  if (!photo) {
    return null
  }

  // The thumbnail shows at once; the original follows when the browser can show it and it fits the budget.
  const sharpSrc = loaded && !saveData() ? openingOriginalUrl(photo, budgetFor(isMobile)) : null
  const span = summary.span
    ? new Intl.DateTimeFormat(toIntlLocale(i18n.language), { year: 'numeric', month: 'short' }).formatRange(
        summary.span.start,
        summary.span.end,
      )
    : null
  const facts = [
    t('gallery.section.count', { count: summary.count }),
    span,
    summary.places > 0 ? t('gallery.opening.places', { count: summary.places }) : null,
  ].filter(Boolean)
  const caption = formatPhotoCaption(photo, i18n.language)
  const aspectRatio = photo.aspectRatio || photo.width / photo.height || 1.5

  const openPhoto = (event: React.MouseEvent<HTMLElement>) => {
    const index = photos.findIndex(item => item.id === photo.id)
    if (index !== -1) {
      viewer.openViewer(index, event.currentTarget)
    }
  }

  return (
    <section className="relative overflow-hidden" aria-label={siteConfig.name}>
      {photo.thumbHash && (
        <Thumbhash
          thumbHash={photo.thumbHash}
          className="pointer-events-none absolute inset-0 size-full scale-125 opacity-35 blur-3xl"
        />
      )}
      <div className="to-background pointer-events-none absolute inset-0 bg-linear-to-b from-transparent from-50%" />
      <div className="relative flex flex-col gap-6 px-5 pt-20 pb-4 lg:flex-row lg:items-end lg:gap-14 lg:px-10 lg:pt-24 lg:pb-8">
        <button
          type="button"
          className="relative block shrink-0 cursor-zoom-in self-center overflow-hidden ring-1 ring-white/10 lg:self-auto"
          style={{ aspectRatio, height: printHeight(aspectRatio, isMobile) }}
          onClick={openPhoto}
          aria-label={caption.title || photo.title || photo.id}
          {...getViewerTransitionTriggerProps(photo.id)}
        >
          {photo.thumbHash && <Thumbhash thumbHash={photo.thumbHash} className="absolute inset-0 size-full" />}
          <img
            src={photo.thumbnailUrl}
            alt=""
            decoding="async"
            onLoad={() => setLoaded(true)}
            className="absolute inset-0 size-full object-cover transition-[opacity,filter] duration-[420ms] ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:!filter-none"
            style={{ opacity: loaded ? 1 : 0, filter: loaded ? 'blur(0px)' : 'blur(14px)' }}
          />
          {sharpSrc && (
            <img
              src={sharpSrc}
              alt=""
              decoding="async"
              onLoad={() => setSharpLoaded(true)}
              className="absolute inset-0 size-full object-cover transition-opacity duration-[420ms] ease-[cubic-bezier(.22,1,.36,1)]"
              style={{ opacity: sharpLoaded ? 1 : 0 }}
            />
          )}
        </button>
        <div className="flex min-w-0 flex-col gap-2 lg:pb-1">
          <h1 className="text-text text-3xl font-semibold tracking-tight lg:text-5xl">{siteConfig.name}</h1>
          <p className="text-text-secondary text-sm tabular-nums lg:text-base">{facts.join(' · ')}</p>
          {(caption.title || caption.primary) && (
            <p className="mt-3 flex flex-col text-xs lg:mt-6 lg:text-sm">
              {caption.title && <span className="text-text">{caption.title}</span>}
              {caption.primary && <span className="text-text-tertiary">{caption.primary}</span>}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
