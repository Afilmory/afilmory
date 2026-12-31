import './PhotoViewer.css'
// Import Swiper styles
import 'swiper/css'
import 'swiper/css/navigation'

import { ActionButton, Thumbhash } from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import type { AnimationFrameRect, MobileViewerDismissSnapshot } from '@afilmory/viewer-motion'
import {
  createInspectorSheetPresentation,
  DEFAULT_MOBILE_VIEWER_MEDIA_TRANSFORM_ORIGIN,
  projectDismissedViewerMediaFrame,
  resolveInspectorSheetHeight,
  SharedElementTransitionPreview,
  useViewerMobileInteractions,
  useViewerTransitions,
} from '@afilmory/viewer-motion'
import { useAtom } from 'jotai'
import { AnimatePresence, m } from 'motion/react'
import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Swiper as SwiperType } from 'swiper'
import { Navigation, Virtual } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import { useMediaQuery } from 'usehooks-ts'

import { injectConfig, siteConfig } from '~/config'
import { useMobile } from '~/hooks/useMobile'
import { deriveAccentFromSources } from '~/lib/color'
import type { LoadingIndicatorRef } from '~/modules/inspector/LoadingIndicator'
import { LoadingIndicator } from '~/modules/inspector/LoadingIndicator'
import { PhotoInspector } from '~/modules/inspector/PhotoInspector'
import { ShareModal } from '~/modules/social/ShareModal'
import type { PhotoManifest } from '~/types/photo'

import { ReactionRail } from '../social'
import { canUsePhotoReactions } from '../social/reaction-availability'
import { ContainedImageFrame } from './ContainedImageFrame'
import { resolvePhotoViewerEntryState, shouldHideCurrentViewerImage } from './entry-animation-state'
import { FILM_STRIP } from './film-strip'
import { GalleryThumbnail } from './GalleryThumbnail'
import { MobilePhotoInspectorSheet } from './MobilePhotoInspectorSheet'
import { getRenderablePhotoRegions } from './photo-region-bounds'
import { PhotoCaption } from './PhotoCaption'
import { ProgressiveImage } from './ProgressiveImage'
import { showAllRegionsAtom } from './regions-visibility'
import { useDesktopInfoPanel } from './useDesktopInfoPanel'
import { usePhotoPrefetch } from './usePhotoPrefetch'

interface PhotoViewerProps {
  photos: PhotoManifest[]
  currentIndex: number
  isOpen: boolean
  onClose: () => void
  onDragDismiss?: (frame: AnimationFrameRect) => void
  onIndexChange: (index: number) => void
  triggerElement: HTMLElement | null
  disableEntryTransition?: boolean
  onExitComplete?: () => void
}

const DESKTOP_SIDEBAR_WIDTH_REM = 20

const getDesktopSidebarWidthPx = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return DESKTOP_SIDEBAR_WIDTH_REM * 16
  }
  const fontSize = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize || '16')
  return DESKTOP_SIDEBAR_WIDTH_REM * (Number.isNaN(fontSize) ? 16 : fontSize)
}

export const PhotoViewer = ({
  photos,
  currentIndex,
  isOpen,
  onClose,
  onDragDismiss,
  onIndexChange,
  triggerElement,
  disableEntryTransition = false,
  onExitComplete,
}: PhotoViewerProps) => {
  const { t } = useTranslation()
  const isMobile = useMobile()
  const canHoverRegions = useMediaQuery('(hover: hover) and (pointer: fine)')
  const showPhotoReactions = canUsePhotoReactions(injectConfig)
  const swiperRef = useRef<SwiperType | null>(null)
  const [isImageZoomed, setIsImageZoomed] = useState(false)
  const [isCurrentImageVisualReady, setIsCurrentImageVisualReady] = useState(false)
  const {
    isOpen: isDesktopInspectorVisible,
    close: closeDesktopInspector,
    toggle: toggleDesktopInspector,
  } = useDesktopInfoPanel()
  const [currentBlobSrc, setCurrentBlobSrc] = useState<string | null>(null)
  const [dragDismissExitFrame, setDragDismissExitFrame] = useState<AnimationFrameRect | null>(null)
  const [entrySuppressedPhotoId] = useState(() => (disableEntryTransition ? (photos[currentIndex]?.id ?? null) : null))
  const [regionAccentColor, setRegionAccentColor] = useState(siteConfig.accentColor)

  const currentPhoto = photos[currentIndex]
  const currentPhotoIdRef = useRef(currentPhoto?.id)
  currentPhotoIdRef.current = currentPhoto?.id
  // Which photo the loaded original belongs to; prefetching waits until it is the current one.
  const [highResReadyPhotoId, setHighResReadyPhotoId] = useState<string | null>(null)

  usePhotoPrefetch({
    currentImageReady: currentPhoto !== undefined && highResReadyPhotoId === currentPhoto.id,
    currentIndex,
    isOpen,
    photos,
  })
  const [showAllRegions, setShowAllRegions] = useAtom(showAllRegionsAtom)
  const [activeRegionId, setActiveRegionId] = useState<string | null>(null)
  const regionAccentSource = siteConfig.viewer?.regions?.accentSource ?? 'system'
  const regionLabelPlacement = siteConfig.viewer?.regions?.labelPlacement ?? 'edge'

  useEffect(() => {
    setActiveRegionId(null)
  }, [currentPhoto?.id])
  const viewerFrameLayout = useMemo(
    () => ({
      desktopSidebarWidthRem: !isMobile && isDesktopInspectorVisible ? DESKTOP_SIDEBAR_WIDTH_REM : 0,
      desktopThumbnailStripHeight: FILM_STRIP.desktop.height,
      mobileThumbnailStripHeight: FILM_STRIP.mobile.height,
    }),
    [isDesktopInspectorVisible, isMobile],
  )
  const desktopSidebarWidthPx = getDesktopSidebarWidthPx()

  const {
    containerRef,
    stageRef,
    entryTransition,
    exitTransition,
    hasTransitionTrigger,
    isViewerContentVisible,
    isEntryAnimating,
    shouldRenderBackdrop,
    thumbHash: transitionThumbHash,
    shouldRenderThumbhash,
    handleEntryTransitionReady,
    handleEntryTransitionComplete,
    handleExitAnimationComplete,
  } = useViewerTransitions({
    disableEntryTransition,
    exitOverrideFrame: dragDismissExitFrame,
    isOpen,
    layout: viewerFrameLayout,
    triggerElement,
    currentItem: currentPhoto
      ? {
          id: currentPhoto.id,
          width: currentPhoto.width,
          height: currentPhoto.height,
          previewSrc: currentPhoto.thumbnailUrl,
          fullSrc: currentPhoto.originalUrl,
          thumbHash: currentPhoto.thumbHash,
        }
      : undefined,
    currentDisplaySrc: currentBlobSrc,
    isMobile,
    onExitComplete,
  })

  const syncSwiperLayout = useCallback(() => {
    const swiper = swiperRef.current
    if (!swiper || swiper.destroyed || !swiper.initialized) {
      return
    }
    swiper.updateSize()
    swiper.updateSlides()
    swiper.slideTo(swiper.activeIndex, 0, false)
  }, [])

  const handleCloseRequest = useCallback(() => {
    setDragDismissExitFrame(null)
    onClose()
  }, [onClose])

  const handleDragDismiss = useCallback(
    (snapshot: MobileViewerDismissSnapshot) => {
      if (!currentPhoto) {
        handleCloseRequest()
        return
      }

      const viewportRect
        = containerRef.current?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
      const stageRect = stageRef.current?.getBoundingClientRect() ?? null
      const projectedFrame = projectDismissedViewerMediaFrame({
        item: {
          width: currentPhoto.width,
          height: currentPhoto.height,
        },
        layout: viewerFrameLayout,
        stageRect,
        viewportRect,
        snapshot,
        isMobile: true,
      })

      setDragDismissExitFrame(projectedFrame)
      onDragDismiss?.(projectedFrame)
      onClose()
    },
    [containerRef, currentPhoto, handleCloseRequest, onClose, onDragDismiss, stageRef, viewerFrameLayout],
  )

  const {
    bindStage,
    closeInspector,
    dismissX,
    inspectorProgress,
    isInspectorVisible: isMobileInspectorVisible,
    isVerticalGestureActive,
    reset: resetMobileInteractions,
    stageHintOpacity,
    stageHintY,
    thumbnailsOpacity,
    thumbnailsY,
    toggleInspector,
    viewerBorderRadius,
    viewerLiftY,
    viewerRotate,
    viewerScale,
    backdropOpacity,
    chromeOpacity,
    chromeY,
  } = useViewerMobileInteractions({
    enabled: isMobile && isOpen,
    isImageZoomed,
    onDismiss: handleDragDismiss,
  })
  const isInspectorVisible = isMobile ? isMobileInspectorVisible : isDesktopInspectorVisible
  const isMobileChromeInteractive = !isMobile || !isMobileInspectorVisible
  const mobileChromeButtonClassName = isMobileChromeInteractive ? 'pointer-events-auto' : 'pointer-events-none'

  useEffect(() => {
    if (isOpen) {
      setDragDismissExitFrame(null)
    }
  }, [isOpen])

  useEffect(() => {
    if (regionAccentSource !== 'photo' || !currentPhoto) {
      setRegionAccentColor(siteConfig.accentColor)
      return
    }

    let isCancelled = false

    ;(async () => {
      try {
        const color = await deriveAccentFromSources({
          thumbHash: currentPhoto.thumbHash,
          thumbnailUrl: currentPhoto.thumbnailUrl,
        })

        if (!isCancelled) {
          setRegionAccentColor(color ?? siteConfig.accentColor)
        }
      }
      catch {
        if (!isCancelled) {
          setRegionAccentColor(siteConfig.accentColor)
        }
      }
    })()

    return () => {
      isCancelled = true
    }
  }, [currentPhoto, regionAccentSource])

  useEffect(() => {
    if (!isOpen) {
      setIsCurrentImageVisualReady(false)
      return
    }

    if (!hasTransitionTrigger) {
      setIsCurrentImageVisualReady(true)
    }
  }, [hasTransitionTrigger, isOpen])

  useEffect(() => {
    if (entryTransition?.variant === 'entry') {
      setIsCurrentImageVisualReady(false)
    }
  }, [entryTransition])

  useEffect(() => {
    if (!isOpen) {
      setIsImageZoomed(false)
      setCurrentBlobSrc(null)
      setHighResReadyPhotoId(null)
      if (!dragDismissExitFrame) {
        resetMobileInteractions()
      }
      setShowAllRegions(false)
    }
  }, [dragDismissExitFrame, isMobile, isOpen, resetMobileInteractions, setShowAllRegions])

  useEffect(() => {
    setShowAllRegions(false)
  }, [currentPhoto?.id, setShowAllRegions])

  const handlePrevious = useCallback(() => {
    if (currentIndex > 0) {
      // Only trigger swiper movement - onSlideChange will call onIndexChange
      swiperRef.current?.slidePrev()
    }
  }, [currentIndex])

  const handleNext = useCallback(() => {
    if (currentIndex < photos.length - 1) {
      // Only trigger swiper movement - onSlideChange will call onIndexChange
      swiperRef.current?.slideNext()
    }
  }, [currentIndex, photos.length])

  // 同步 Swiper 的索引
  useEffect(() => {
    if (swiperRef.current && swiperRef.current.activeIndex !== currentIndex) {
      swiperRef.current.slideTo(currentIndex, 300)
    }
    // 切换图片时重置缩放状态
    setDragDismissExitFrame(null)
    setIsImageZoomed(false)
    if (isMobile) {
      resetMobileInteractions()
    }
  }, [currentIndex, isMobile, resetMobileInteractions])

  // 当图片缩放状态改变时，控制 Swiper 的触摸行为
  useEffect(() => {
    if (swiperRef.current) {
      if (isImageZoomed || (isMobile && (isVerticalGestureActive || isInspectorVisible))) {
        // 图片被缩放时，禁用 Swiper 的触摸滑动
        swiperRef.current.allowTouchMove = false
      }
      else {
        // 图片未缩放时，启用 Swiper 的触摸滑动
        swiperRef.current.allowTouchMove = true
      }
    }
  }, [isImageZoomed, isInspectorVisible, isMobile, isVerticalGestureActive])

  const loadingIndicatorRef = useRef<LoadingIndicatorRef>(null)
  // 处理图片缩放状态变化
  const handleZoomChange = useCallback((isZoomed: boolean) => {
    setIsImageZoomed(isZoomed)
  }, [])

  // 处理 blobSrc 变化
  const handleBlobSrcChange = useCallback((blobSrc: string | null) => {
    setCurrentBlobSrc(blobSrc)
    setHighResReadyPhotoId(blobSrc ? (currentPhotoIdRef.current ?? null) : null)
  }, [])

  useEffect(() => {
    if (isMobile && isImageZoomed && isInspectorVisible) {
      closeInspector()
    }
  }, [closeInspector, isImageZoomed, isInspectorVisible, isMobile])

  const currentThumbHash = transitionThumbHash
  const { shouldMountImageStage, shouldShowEntryImageCatchup } = resolvePhotoViewerEntryState({
    hasTransitionTrigger,
    isCurrentImageVisualReady,
    isEntryTransitionActive: entryTransition?.variant === 'entry',
    isOpen,
    isViewerContentVisible,
  })

  // 键盘导航
  useEffect(() => {
    if (!isOpen) {
      return
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      switch (event.key) {
        case 'ArrowLeft': {
          event.preventDefault()
          handlePrevious()
          break
        }
        case 'ArrowRight': {
          event.preventDefault()
          handleNext()
          break
        }
        case 'Escape': {
          event.preventDefault()
          handleCloseRequest()
          break
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, handleCloseRequest, handlePrevious, handleNext])

  useEffect(() => {
    if (!shouldMountImageStage) {
      swiperRef.current = null
    }
  }, [shouldMountImageStage])

  if (!currentPhoto) {
    return null
  }

  return (
    <>
      <AnimatePresence>
        {shouldRenderBackdrop && (
          <m.div
            key="photo-viewer-backdrop"
            initial={disableEntryTransition ? false : { opacity: 0 }}
            animate={{ opacity: isOpen ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={Spring.presets.smooth}
            className="fixed inset-0"
          >
            <m.div
              className="bg-material-opaque absolute inset-0"
              style={isMobile ? { opacity: backdropOpacity } : undefined}
            />
          </m.div>
        )}
      </AnimatePresence>
      {/* 固定背景层防止透出 */}
      {/* 交叉溶解的 Blurhash 背景 */}
      <AnimatePresence mode="sync">
        {shouldRenderThumbhash && (
          <m.div
            key={`${currentPhoto.id}-thumbhash`}
            initial={disableEntryTransition ? false : { opacity: 0 }}
            animate={{ opacity: isOpen ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={Spring.presets.smooth}
            className="fixed inset-0"
          >
            {currentThumbHash && <Thumbhash thumbHash={currentThumbHash} className="size-fill scale-110" />}
          </m.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {(isOpen || Boolean(exitTransition)) && (
          <m.div
            ref={containerRef}
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{
              touchAction: isMobile ? 'manipulation' : 'none',
              pointerEvents: !isOpen || !isViewerContentVisible || isEntryAnimating ? 'none' : 'auto',
            }}
            initial={false}
            animate={{ opacity: isOpen ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={isOpen ? Spring.presets.smooth : { duration: 0.16, ease: 'easeOut' }}
          >
            <div className={`flex size-full ${isMobile ? 'flex-col' : 'flex-row'}`}>
              <div className="z-1 flex min-h-0 min-w-0 flex-1 flex-col" {...(isMobile ? bindStage() : {})}>
                <m.div
                  className={`flex min-h-0 min-w-0 flex-1 flex-col ${isMobile ? 'overflow-hidden' : ''}`}
                  style={
                    isMobile
                      ? {
                          x: dismissX,
                          y: viewerLiftY,
                          scale: viewerScale,
                          rotate: viewerRotate,
                          borderRadius: viewerBorderRadius,
                          transformOrigin: DEFAULT_MOBILE_VIEWER_MEDIA_TRANSFORM_ORIGIN,
                          touchAction: 'none',
                        }
                      : undefined
                  }
                >
                  <m.div
                    className="group/photo-viewer relative flex min-h-0 min-w-0 flex-1"
                    initial={false}
                    animate={{ opacity: 1 }}
                  >
                    {/* 顶部工具栏 */}
                    <m.div
                      initial={disableEntryTransition ? false : { opacity: 0 }}
                      animate={{ opacity: isViewerContentVisible ? 1 : 0 }}
                      exit={{ opacity: 0 }}
                      transition={Spring.presets.snappy}
                      className={`pointer-events-none absolute ${isMobile ? 'top-2 right-2 left-2' : 'top-4 right-4 left-4'} z-30 flex items-center justify-between`}
                      style={isMobile ? { opacity: chromeOpacity, y: chromeY } : undefined}
                    >
                      {/* 左侧工具按钮 */}
                      <div className="flex items-center gap-2">
                        {/* 信息按钮 - 在移动设备上显示 */}
                        {isMobile && (
                          <ActionButton
                            disabled={!isMobileChromeInteractive}
                            className={mobileChromeButtonClassName}
                            active={isInspectorVisible}
                            onClick={toggleInspector}
                            aria-label={t('viewer.info.toggle')}
                            aria-pressed={isInspectorVisible}
                          >
                            <i className="i-mingcute-information-line" />
                          </ActionButton>
                        )}
                      </div>

                      {/* 右侧按钮组 */}
                      <div className="flex items-center gap-2">
                        {/* 信息面板开关（桌面端，状态记在本机） */}
                        {!isMobile && (
                          <ActionButton
                            active={isInspectorVisible}
                            onClick={toggleDesktopInspector}
                            title={t('viewer.info.toggle')}
                            aria-label={t('viewer.info.toggle')}
                            aria-pressed={isInspectorVisible}
                          >
                            <i className="i-mingcute-information-line" aria-hidden="true" />
                          </ActionButton>
                        )}

                        {/* 分享按钮 */}
                        <ShareModal
                          photo={currentPhoto}
                          blobSrc={currentBlobSrc || undefined}
                          trigger={(
                            <ActionButton
                              disabled={!isMobileChromeInteractive}
                              className={mobileChromeButtonClassName}
                              title={t('photo.share.title')}
                            >
                              <i className="i-mingcute-share-2-line" />
                            </ActionButton>
                          )}
                        />

                        {/* 关闭按钮 */}
                        <ActionButton
                          disabled={!isMobileChromeInteractive}
                          className={mobileChromeButtonClassName}
                          onClick={handleCloseRequest}
                          aria-label={t('viewer.close')}
                          title={t('viewer.close')}
                        >
                          <i className="i-mingcute-close-line" />
                        </ActionButton>
                      </div>
                    </m.div>

                    {/* 加载指示器 */}
                    <LoadingIndicator ref={loadingIndicatorRef} />
                    <PhotoCaption
                      photo={currentPhoto}
                      isMobile={isMobile}
                      chromeOpacity={isMobile ? chromeOpacity : undefined}
                      hidden={isImageZoomed || !isViewerContentVisible || (isMobile && isInspectorVisible)}
                    />
                    <div
                      ref={stageRef}
                      className="relative flex h-full w-full items-center justify-center"
                      data-photo-viewer-stage="true"
                      style={{
                        touchAction: isMobile ? 'pan-x pinch-zoom' : 'pan-y',
                        opacity: exitTransition ? 0 : 1,
                      }}
                    >
                      {shouldShowEntryImageCatchup && (
                        <div
                          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                          data-photo-viewer-entry-catchup="true"
                        >
                          <ContainedImageFrame width={currentPhoto.width} height={currentPhoto.height}>
                            {currentThumbHash && (
                              <Thumbhash
                                thumbHash={currentThumbHash}
                                className="pointer-events-none absolute inset-0 size-full"
                              />
                            )}
                            <img
                              src={currentPhoto.thumbnailUrl || currentPhoto.originalUrl}
                              alt=""
                              className="absolute inset-0 block size-full object-contain"
                              draggable={false}
                            />
                          </ContainedImageFrame>
                        </div>
                      )}

                      {shouldMountImageStage ? (
                        <Swiper
                          modules={[Navigation, Virtual]}
                          spaceBetween={0}
                          slidesPerView={1}
                          initialSlide={currentIndex}
                          virtual
                          onSwiper={(swiper) => {
                            swiperRef.current = swiper
                            swiper.allowTouchMove
                              = !isImageZoomed && !(isMobile && (isVerticalGestureActive || isInspectorVisible))
                          }}
                          onSlideChange={(swiper) => {
                            onIndexChange(swiper.activeIndex)
                          }}
                          className="h-full w-full"
                          style={{ touchAction: isMobile ? 'pan-x' : 'pan-y' }}
                        >
                          {photos.map((photo, index) => {
                            const isCurrentImage = index === currentIndex
                            const hideCurrentImage = shouldHideCurrentViewerImage({
                              isCurrentImage,
                              isEntryImageCatchupVisible: shouldShowEntryImageCatchup,
                            })
                            const suppressSlideEntry
                              = (isCurrentImage && entryTransition?.variant === 'entry')
                                || photo.id === entrySuppressedPhotoId
                            return (
                              <SwiperSlide
                                key={photo.id}
                                className="flex items-center justify-center"
                                virtualIndex={index}
                              >
                                {showPhotoReactions && <ReactionRail photoId={photo.id} />}
                                <m.div
                                  initial={suppressSlideEntry ? false : { opacity: 0.5, scale: 0.95 }}
                                  animate={suppressSlideEntry ? undefined : { opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.95 }}
                                  transition={suppressSlideEntry ? undefined : Spring.presets.smooth}
                                  className="relative flex h-full w-full items-center justify-center"
                                  style={{
                                    opacity: hideCurrentImage ? 0 : 1,
                                    pointerEvents: hideCurrentImage ? 'none' : undefined,
                                  }}
                                >
                                  <ProgressiveImage
                                    loadingIndicatorRef={loadingIndicatorRef}
                                    isCurrentImage={isCurrentImage}
                                    src={photo.originalUrl}
                                    thumbnailSrc={photo.thumbnailUrl}
                                    alt={photo.title}
                                    width={isCurrentImage ? currentPhoto.width : undefined}
                                    height={isCurrentImage ? currentPhoto.height : undefined}
                                    className="h-full w-full object-contain"
                                    enablePan={isCurrentImage ? !isMobile || isImageZoomed : true}
                                    enableZoom={true}
                                    shouldRenderHighRes={isCurrentImage && isViewerContentVisible && isOpen}
                                    onZoomChange={isCurrentImage ? handleZoomChange : undefined}
                                    onBlobSrcChange={isCurrentImage ? handleBlobSrcChange : undefined}
                                    onVisualReadyChange={isCurrentImage ? setIsCurrentImageVisualReady : undefined}
                                    disableThumbnailTransition={isCurrentImage && entryTransition?.variant === 'entry'}
                                    videoSource={
                                      photo.video?.type === 'motion-photo'
                                        ? {
                                            type: 'motion-photo',
                                            imageUrl: photo.originalUrl,
                                            offset: photo.video.offset,
                                            size: photo.video.size,
                                            presentationTimestamp: photo.video.presentationTimestamp,
                                          }
                                        : photo.video?.type === 'live-photo'
                                          ? {
                                              type: 'live-photo',
                                              videoUrl: photo.video.videoUrl,
                                            }
                                          : { type: 'none' }
                                    }
                                    shouldAutoPlayVideoOnce={isCurrentImage}
                                    regions={getRenderablePhotoRegions(
                                      photo.regions,
                                      photo.width,
                                      photo.height,
                                      photo.exif?.Orientation,
                                      photo.exif?.RegionInfo,
                                    )}
                                    regionOrientation={photo.exif?.Orientation}
                                    regionAccentColor={regionAccentColor}
                                    regionLabelPlacement={regionLabelPlacement}
                                    activeRegionId={isCurrentImage ? activeRegionId : null}
                                    showAllRegions={isCurrentImage ? showAllRegions : false}
                                    enableRegionHover={isCurrentImage && canHoverRegions}
                                    onActiveRegionChange={isCurrentImage ? setActiveRegionId : undefined}
                                    isHDR={photo.isHDR}
                                  />
                                </m.div>
                              </SwiperSlide>
                            )
                          })}
                        </Swiper>
                      ) : (
                        <div className="h-full w-full" />
                      )}

                      {isMobile && (
                        <m.div
                          className="bg-material-ultra-thick pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1 text-xs text-white/70 backdrop-blur-xl"
                          style={{ opacity: stageHintOpacity, y: stageHintY }}
                        >
                          <i className="i-mingcute-arrow-up-line text-sm" />
                          <i className="i-mingcute-information-line text-sm" />
                          <span className="h-3 w-px bg-white/10" />
                          <i className="i-mingcute-arrow-down-line text-sm" />
                          <i className="i-mingcute-close-line text-sm" />
                        </m.div>
                      )}

                      {/* 自定义导航按钮 */}
                      {!isMobile && (
                        <Fragment>
                          {currentIndex > 0 && (
                            <ActionButton
                              className="absolute top-1/2 left-4 z-20 -translate-y-1/2 opacity-0 group-hover/photo-viewer:opacity-100"
                              onClick={handlePrevious}
                            >
                              <i className="i-mingcute-left-line text-xl" />
                            </ActionButton>
                          )}

                          {currentIndex < photos.length - 1 && (
                            <ActionButton
                              className="absolute top-1/2 right-4 z-20 -translate-y-1/2 opacity-0 group-hover/photo-viewer:opacity-100"
                              onClick={handleNext}
                            >
                              <i className="i-mingcute-right-line text-xl" />
                            </ActionButton>
                          )}
                        </Fragment>
                      )}
                    </div>
                  </m.div>

                  <m.div
                    style={isMobile ? { opacity: thumbnailsOpacity, y: thumbnailsY } : undefined}
                    className={isMobile && isInspectorVisible ? 'pointer-events-none' : undefined}
                  >
                    <Suspense>
                      <GalleryThumbnail
                        currentIndex={currentIndex}
                        photos={photos}
                        onIndexChange={onIndexChange}
                        visible={isViewerContentVisible}
                        disableEntryTransition={disableEntryTransition}
                      />
                    </Suspense>
                  </m.div>
                </m.div>
              </div>

              <Suspense>
                {isMobile ? (
                  <MobilePhotoInspectorSheet
                    createPresentation={createInspectorSheetPresentation}
                    currentPhoto={currentPhoto}
                    exifData={currentPhoto.exif}
                    activeRegionId={activeRegionId}
                    isInteractive={isMobileInspectorVisible}
                    progress={inspectorProgress}
                    resolveHeight={resolveInspectorSheetHeight}
                    onClose={closeInspector}
                    onActiveRegionChange={setActiveRegionId}
                  />
                ) : (
                  <AnimatePresence initial={false}>
                    {isInspectorVisible && (
                      <m.div
                        key="desktop-photo-inspector"
                        className="relative z-10 h-full shrink-0 overflow-hidden"
                        initial={{ width: 0 }}
                        animate={{ width: desktopSidebarWidthPx }}
                        exit={{ width: 0 }}
                        transition={Spring.presets.smooth}
                        onUpdate={syncSwiperLayout}
                        onAnimationComplete={syncSwiperLayout}
                      >
                        <PhotoInspector
                          currentPhoto={currentPhoto}
                          exifData={currentPhoto.exif}
                          activeRegionId={activeRegionId}
                          visible={isViewerContentVisible}
                          onClose={closeDesktopInspector}
                          onActiveRegionChange={setActiveRegionId}
                        />
                      </m.div>
                    )}
                  </AnimatePresence>
                )}
              </Suspense>
            </div>
          </m.div>
        )}
      </AnimatePresence>
      {entryTransition && (
        <SharedElementTransitionPreview
          key={`${entryTransition.variant}-${entryTransition.itemId}`}
          transition={entryTransition}
          onReady={handleEntryTransitionReady}
          onComplete={handleEntryTransitionComplete}
          renderPlaceholder={thumbHash => (
            <Thumbhash thumbHash={thumbHash} className="pointer-events-none absolute inset-0 h-full w-full" />
          )}
        />
      )}
      {exitTransition && (
        <SharedElementTransitionPreview
          key={`${exitTransition.variant}-${exitTransition.itemId}`}
          transition={exitTransition}
          onComplete={handleExitAnimationComplete}
          renderPlaceholder={thumbHash => (
            <Thumbhash thumbHash={thumbHash} className="pointer-events-none absolute inset-0 h-full w-full" />
          )}
        />
      )}
    </>
  )
}
