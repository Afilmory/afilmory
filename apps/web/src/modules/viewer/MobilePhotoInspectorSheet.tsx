import type { PickedExif } from '@afilmory/builder'
import { MobileTabGroup, MobileTabItem } from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import type { resolveInspectorSheetHeight } from '@afilmory/viewer-motion'
import { createInspectorSheetPresentation } from '@afilmory/viewer-motion'
import { useQuery } from '@tanstack/react-query'
import type { AnimationPlaybackControls, MotionValue } from 'motion/react'
import { animate, m, useMotionValue, useTransform } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { injectConfig } from '~/config'
import { useViewport } from '~/hooks/useViewport'
import { commentsApi } from '~/lib/api/comments'
import { ExifPanelContent } from '~/modules/metadata/ExifPanel'
import { CommentsPanel } from '~/modules/social/comments'
import type { PhotoManifest } from '~/types/photo'

import type { InspectorSheetSnap } from './inspector-sheet-snaps'
import { dragSheetHeight, resolveInspectorSheetSnaps, settleInspectorSheet } from './inspector-sheet-snaps'

type Tab = 'info' | 'comments'

interface MobilePhotoInspectorSheetProps {
  createPresentation?: typeof createInspectorSheetPresentation
  currentPhoto: PhotoManifest
  exifData: PickedExif | null
  activeRegionId?: string | null
  isInteractive: boolean
  progress: MotionValue<number>
  /** Unused since the sheet has two heights (see inspector-sheet-snaps); PhotoViewer still passes it. */
  resolveHeight?: typeof resolveInspectorSheetHeight
  onClose: () => void
  onActiveRegionChange?: (regionId: string | null) => void
}

export const MobilePhotoInspectorSheet = ({
  createPresentation = createInspectorSheetPresentation,
  currentPhoto,
  exifData,
  activeRegionId,
  isInteractive,
  progress,
  onClose,
  onActiveRegionChange,
}: MobilePhotoInspectorSheetProps) => {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState<Tab>('info')
  const sheetRef = useRef<HTMLDivElement>(null)
  const viewportHeight = useViewport(value => value.h) || (typeof window !== 'undefined' ? window.innerHeight : 844)
  const snaps = useMemo(() => resolveInspectorSheetSnaps(viewportHeight), [viewportHeight])
  const [snap, setSnap] = useState<InspectorSheetSnap>('compact')
  const height = useMotionValue(snaps.compact)
  const heightAnimationRef = useRef<AnimationPlaybackControls | null>(null)
  const dragRef = useRef<{ pointerId: number, startY: number, startHeight: number, dragging: boolean } | null>(null)
  const suppressClickRef = useRef(false)

  const settleTo = useCallback(
    (target: InspectorSheetSnap) => {
      setSnap(target)
      heightAnimationRef.current?.stop()
      heightAnimationRef.current = animate(height, snaps[target], Spring.presets.smooth)
    },
    [height, snaps],
  )

  const showSocialFeatures = injectConfig.useCloud
  const { data: commentCount } = useQuery({
    queryKey: ['comment-count', currentPhoto.id],
    queryFn: () => commentsApi.count(currentPhoto.id),
    enabled: showSocialFeatures,
  })
  const hasComments = (commentCount?.count ?? 0) > 0

  useEffect(() => {
    setActiveTab('info')
  }, [currentPhoto.id])

  useEffect(() => {
    if (!isInteractive) {
      const { activeElement } = document
      if (activeElement instanceof HTMLElement && sheetRef.current?.contains(activeElement)) {
        activeElement.blur()
      }
    }
  }, [isInteractive])

  const handleClose = useCallback(() => {
    const { activeElement } = document
    if (activeElement instanceof HTMLElement && sheetRef.current?.contains(activeElement)) {
      activeElement.blur()
    }

    onClose()
  }, [onClose])

  // Follow viewport changes at the current height.
  const snapRef = useRef(snap)
  snapRef.current = snap
  useEffect(() => {
    if (!dragRef.current?.dragging) {
      heightAnimationRef.current?.stop()
      height.set(snaps[snapRef.current])
    }
  }, [height, snaps])

  // Every opening starts at the compact height.
  useEffect(
    () =>
      progress.on('change', (latest) => {
        if (latest <= 0.001) {
          heightAnimationRef.current?.stop()
          setSnap('compact')
          height.jump(snaps.compact)
        }
      }),
    [height, progress, snaps],
  )

  const handleDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return
    }
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, startHeight: height.get(), dragging: false }
  }

  const handleDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    const deltaY = event.clientY - drag.startY
    if (!drag.dragging) {
      if (Math.abs(deltaY) < 6) {
        return
      }
      drag.dragging = true
      event.currentTarget.setPointerCapture(event.pointerId)
      heightAnimationRef.current?.stop()
    }
    height.set(dragSheetHeight({ startHeight: drag.startHeight, deltaY, snaps }))
  }

  const handleDragEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }
    dragRef.current = null
    if (!drag.dragging) {
      return
    }
    suppressClickRef.current = true
    const target = settleInspectorSheet({ height: height.get(), velocity: height.getVelocity(), snaps })
    if (target === 'closed') {
      handleClose()
      return
    }
    settleTo(target)
  }

  const handleHeaderClickCapture = (event: React.MouseEvent) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      event.preventDefault()
      event.stopPropagation()
    }
  }

  // Off-screen distance uses the tallest height so the sheet always leaves the screen.
  const sheetHeight = snaps.expanded
  const getSheetPresentation = () => createPresentation({ progress: progress.get(), sheetHeight })
  const sheetY = useTransform(() => getSheetPresentation().y)
  const sheetOpacity = useTransform(() => getSheetPresentation().opacity)
  const sheetScale = useTransform(() => getSheetPresentation().scale)

  return (
    <m.div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center"
      aria-hidden={!isInteractive}
      inert={!isInteractive}
      style={{
        y: sheetY,
        opacity: sheetOpacity,
      }}
    >
      <m.div
        ref={sheetRef}
        className="bg-material-ultra-thick border-accent/20 pointer-events-auto relative flex w-full max-w-screen-lg flex-col overflow-hidden rounded-t-[28px] border text-white backdrop-blur-3xl"
        style={{
          height,
          scale: sheetScale,
          transformOrigin: '50% 100%',
          boxShadow:
            '0 -20px 64px color-mix(in srgb, var(--color-accent) 16%, transparent), 0 -8px 28px rgba(0, 0, 0, 0.32)',
          pointerEvents: isInteractive ? 'auto' : 'none',
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 rounded-t-[28px]"
          style={{
            background:
              'linear-gradient(180deg, rgba(255, 255, 255, 0.08), transparent 16%, color-mix(in srgb, var(--color-accent) 7%, transparent))',
          }}
        />

        <div
          className="relative z-10 flex shrink-0 touch-none flex-col px-4"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          onClickCapture={handleHeaderClickCapture}
        >
          <button
            type="button"
            className="flex h-6 w-full items-center justify-center"
            aria-label={t(snap === 'compact' ? 'inspector.sheet.expand' : 'inspector.sheet.collapse')}
            aria-expanded={snap === 'expanded'}
            onClick={() => settleTo(snap === 'compact' ? 'expanded' : 'compact')}
          >
            <span className="h-1.5 w-11 rounded-full bg-white/20" />
          </button>

          <div className="flex items-center gap-2 pb-1">
            <div className="min-w-0 flex-1">
              {showSocialFeatures ? (
                <MobileTabGroup value={activeTab} onValueChanged={value => setActiveTab(value as Tab)}>
                  <MobileTabItem
                    value="info"
                    label={(
                      <div className="flex items-center">
                        <i className="i-mingcute-information-line mr-1.5 text-base" />
                        {t('inspector.tab.info')}
                      </div>
                    )}
                  />
                  <MobileTabItem
                    value="comments"
                    label={(
                      <div className="flex items-center">
                        <i className="i-mingcute-comment-line mr-1.5 text-base" />
                        {t('inspector.tab.comments')}
                        {hasComments && <div className="bg-accent ml-1.5 size-1.5 rounded-full" />}
                      </div>
                    )}
                  />
                </MobileTabGroup>
              ) : (
                <div className="text-base font-semibold text-white">{t('exif.header.title')}</div>
              )}
            </div>

            <button
              type="button"
              className="hover:bg-accent/10 flex size-9 shrink-0 items-center justify-center rounded-xl text-white/80 transition-colors hover:text-white"
              onClick={handleClose}
              aria-label="Close details"
            >
              <i className="i-mingcute-close-line text-lg" />
            </button>
          </div>
        </div>

        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          {activeTab === 'info' ? (
            <ExifPanelContent
              currentPhoto={currentPhoto}
              exifData={exifData}
              activeRegionId={activeRegionId}
              onActiveRegionChange={onActiveRegionChange}
              rootClassName="min-h-0 flex-1"
              viewportClassName="px-4 pb-[calc(env(safe-area-inset-bottom)+20px)] **:select-text"
            />
          ) : (
            <div className="min-h-0 flex-1 pb-[calc(env(safe-area-inset-bottom)+8px)]">
              <CommentsPanel photoId={currentPhoto.id} />
            </div>
          )}
        </div>
      </m.div>
    </m.div>
  )
}
