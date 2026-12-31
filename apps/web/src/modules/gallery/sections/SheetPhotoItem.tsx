import { Thumbhash } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { getViewerTransitionTriggerProps } from '@afilmory/viewer-motion'
import { memo, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useContextPhotos, usePhotoViewer } from '~/hooks/usePhotoViewer'
import { isMobileDevice } from '~/lib/device-viewport'
import { formatPhotoCaption } from '~/modules/viewer/photo-caption'
import type { PhotoManifest } from '~/types/photo'

import { sheetCaptionFit } from './sheet-caption-fit'
import { useLivePhotoPreview } from './useLivePhotoPreview'

const LiveBadge = ({ converting, error }: { converting: boolean, error: Error | null }) => {
  const { t } = useTranslation()
  return (
    <span
      title={
        error?.message ?? (isMobileDevice ? t('photo.live.tooltip.mobile.main') : t('photo.live.tooltip.desktop.main'))
      }
      className="absolute top-1.5 left-1.5 z-20 flex size-6 items-center justify-center rounded-full border border-white/10 bg-black/40 text-white backdrop-blur-md"
    >
      <i
        aria-label={t('photo.live.badge')}
        className={clsxm(
          'text-sm',
          converting ? 'i-mingcute-loading-line animate-spin' : 'i-mingcute-live-photo-line',
          error && 'text-yellow',
        )}
      />
    </span>
  )
}

export const SheetPhotoItem = memo(
  ({ data, width, height }: { data: PhotoManifest, width: number, height: number }) => {
    const photos = useContextPhotos()
    const photoViewer = usePhotoViewer()
    const { t, i18n } = useTranslation()
    const [imageLoaded, setImageLoaded] = useState(false)
    const [imageError, setImageError] = useState(false)
    const live = useLivePhotoPreview(data, imageLoaded)

    const fit = sheetCaptionFit(width, height)
    const caption = useMemo(() => formatPhotoCaption(data, i18n.language), [data, i18n.language])
    const title = fit.title ? caption.title : null
    const params = fit.params ? caption.params : null
    const hasCaption = imageLoaded && (title || params)

    const handleClick = (event: React.MouseEvent<HTMLElement>) => {
      const photoIndex = photos.findIndex(photo => photo.id === data.id)
      if (photoIndex !== -1) {
        photoViewer.openViewer(photoIndex, event.currentTarget)
      }
    }

    return (
      <div
        className="bg-fill-quaternary group relative cursor-pointer overflow-hidden"
        style={{ width, height }}
        {...getViewerTransitionTriggerProps(data.id)}
        onClick={handleClick}
        onPointerEnter={live.onPointerEnter}
        onPointerLeave={live.onPointerLeave}
      >
        {data.thumbHash && <Thumbhash thumbHash={data.thumbHash} className="absolute inset-0" />}

        {!imageError && (
          <img
            src={data.thumbnailUrl}
            alt={data.title}
            loading="lazy"
            className="absolute inset-0 size-full object-cover"
            onLoad={() => setImageLoaded(true)}
            onError={() => setImageError(true)}
          />
        )}

        {live.hasVideo && (
          <video
            ref={live.videoRef}
            className={clsxm(
              'absolute inset-0 size-full object-cover',
              live.playing ? 'z-10' : 'pointer-events-none opacity-0',
            )}
            muted
            playsInline
            onEnded={live.onEnded}
          />
        )}

        {imageError && (
          <div
            className="text-text-tertiary absolute inset-0 flex items-center justify-center"
            title={t('photo.error.loading')}
          >
            <i className="i-mingcute-image-line text-2xl" />
          </div>
        )}

        {live.hasVideo && !live.playing && <LiveBadge converting={live.converting} error={live.error} />}

        {hasCaption && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-0.5 bg-linear-to-t from-black/70 via-black/35 to-transparent px-2.5 pt-8 pb-2 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
            {title && <p className="truncate text-sm leading-tight font-medium">{title}</p>}
            {params && <p className="truncate text-[11px] leading-tight text-white/75 tabular-nums">{params}</p>}
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 z-20 opacity-0 ring-1 ring-white/25 transition-opacity duration-200 ring-inset group-hover:opacity-100" />
      </div>
    )
  },
)
