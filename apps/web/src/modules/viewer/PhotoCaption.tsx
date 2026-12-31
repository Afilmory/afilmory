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
  const { primary, params } = useMemo(() => formatPhotoCaption(photo, i18n.language), [photo, i18n.language])

  if (!primary && !params) {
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
        className={isMobile ? 'relative px-3 pt-10 pb-3' : 'relative px-5 pt-16 pb-4'}
      >
        <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/20 to-transparent" />
        <div className="relative flex max-w-[min(36rem,80%)] flex-col gap-0.5 text-white">
          {primary && (
            <p className={isMobile ? 'truncate text-xs font-medium' : 'truncate text-sm font-medium'}>{primary}</p>
          )}
          {params && (
            <p className="truncate font-mono text-[11px] whitespace-pre text-white/70 tabular-nums">{params}</p>
          )}
        </div>
      </m.div>
    </m.div>
  )
}
