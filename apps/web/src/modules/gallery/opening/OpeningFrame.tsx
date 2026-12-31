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

/** The first screen of the gallery: one photo, full bleed, with what this gallery holds. */
export const OpeningFrame = () => {
  const { t, i18n } = useTranslation()
  const isMobile = useMobile()
  const photo = useOpeningPhoto(isMobile)
  const summary = useGallerySummary()
  const photos = useContextPhotos()
  const viewer = usePhotoViewer()
  const [loaded, setLoaded] = useState(false)
  const [sharpLoaded, setSharpLoaded] = useState(false)
  const [element, setElement] = useState<HTMLElement | null>(null)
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

  const openPhoto = (event: React.MouseEvent<HTMLElement>) => {
    const index = photos.findIndex(item => item.id === photo.id)
    if (index !== -1) {
      viewer.openViewer(index, event.currentTarget)
    }
  }

  return (
    <section ref={setElement} className="relative h-svh w-full overflow-hidden" aria-label={siteConfig.name}>
      <button
        type="button"
        className="absolute inset-0 block size-full cursor-zoom-in"
        onClick={openPhoto}
        aria-label={photo.title || photo.id}
        {...getViewerTransitionTriggerProps(photo.id)}
      >
        {photo.thumbHash && (
          <Thumbhash thumbHash={photo.thumbHash} className="absolute inset-0 size-full scale-105 blur-sm" />
        )}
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
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-black/70 via-black/25 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 px-5 pb-24 lg:px-10 lg:pb-16">
        <h1 className="text-3xl font-semibold tracking-tight text-white lg:text-5xl">{siteConfig.name}</h1>
        <p className="text-sm text-white/75 lg:text-base">{facts.join(' · ')}</p>
      </div>
      <button
        type="button"
        onClick={() => element?.nextElementSibling?.scrollIntoView({ behavior: 'smooth' })}
        className="absolute right-10 bottom-16 hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-white/80 transition-colors hover:text-white lg:flex"
      >
        <i className="i-mingcute-arrow-down-line" aria-hidden="true" />
        {t('gallery.opening.scroll')}
      </button>
    </section>
  )
}
