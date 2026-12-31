import { Spring } from '@afilmory/utils'
import type { MotionValue } from 'motion/react'
import { m } from 'motion/react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import type { PhotoManifest } from '~/types/photo'

import { formatPhotoCaption } from './photo-caption'

interface PhotoCaptionProps {
  photo: PhotoManifest
  hidden: boolean
  isMobile: boolean
  /** Mobile chrome fade driven by the stage gestures. */
  chromeOpacity?: MotionValue<number>
}

export const PhotoCaption = ({ photo, hidden, isMobile, chromeOpacity }: PhotoCaptionProps) => {
  const { i18n } = useTranslation()
  const { title, primary, params } = useMemo(() => formatPhotoCaption(photo, i18n.language), [photo, i18n.language])

  if (!title && !primary && !params) {
    return null
  }

  return (
    <m.div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20"
      style={chromeOpacity ? { opacity: chromeOpacity } : undefined}
    >
      <m.div
        initial={false}
        animate={{ opacity: hidden ? 0 : 1 }}
        transition={Spring.presets.snappy}
        aria-hidden={hidden}
        className={isMobile ? 'relative px-4 pt-12 pb-3' : 'relative px-6 pt-24 pb-5'}
      >
        <div className="absolute inset-0 bg-linear-to-t from-black/60 via-black/25 to-transparent" />
        <div className="relative flex max-w-[min(36rem,80%)] flex-col text-white">
          {title && (
            <p className={isMobile ? 'truncate text-sm font-semibold' : 'truncate text-lg font-semibold'}>{title}</p>
          )}
          {primary && (
            <p className={isMobile ? 'mt-0.5 truncate text-xs text-white/75' : 'mt-1 truncate text-sm text-white/75'}>
              {primary}
            </p>
          )}
          {params && (
            <p
              className={
                isMobile
                  ? 'mt-1 truncate font-mono text-[11px] whitespace-pre text-white/55 tabular-nums'
                  : 'mt-1.5 truncate font-mono text-xs whitespace-pre text-white/55 tabular-nums'
              }
            >
              {params}
            </p>
          )}
        </div>
      </m.div>
    </m.div>
  )
}
