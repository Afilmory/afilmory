import type { AppleGainMapSource } from '@afilmory/webgl-viewer'
import { LoadingState } from '@afilmory/webgl-viewer'
import type { TFunction } from 'i18next'
import { startTransition, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { MenuItemSeparator, MenuItemText } from '~/atoms/context-menu'
import { isMobileDevice } from '~/lib/device-viewport'
import { ImageLoaderManager } from '~/lib/image-loader-manager'
import type { LoadingIndicatorRef } from '~/modules/inspector/LoadingIndicator'
import type { LivePhotoVideoHandle } from '~/modules/media/LivePhotoVideo'

import type { ProgressiveImageState } from './types'
import { SHOW_SCALE_INDICATOR_DURATION } from './types'

export const useProgressiveImageState = (): [
  ProgressiveImageState,
  {
    setGainMap: (gainMap: AppleGainMapSource | undefined) => void
    setBlobSrc: (src: string | null) => void
    setHighResLoaded: (loaded: boolean) => void
    setError: (error: boolean) => void
    setIsHighResImageRendered: (rendered: boolean) => void
    setCurrentScale: (scale: number) => void
    setShowScaleIndicator: (show: boolean) => void
    setIsThumbnailLoaded: (loaded: boolean) => void
    setIsLivePhotoPlaying: (playing: boolean) => void
  },
] => {
  const [gainMap, setGainMap] = useState<AppleGainMapSource>()
  const [blobSrc, setBlobSrc] = useState<string | null>(null)
  const [highResLoaded, setHighResLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [isHighResImageRendered, setIsHighResImageRendered] = useState(false)
  const [currentScale, setCurrentScale] = useState(1)
  const [showScaleIndicator, setShowScaleIndicator] = useState(false)
  const [isThumbnailLoaded, setIsThumbnailLoaded] = useState(false)
  const [isLivePhotoPlaying, setIsLivePhotoPlaying] = useState(false)

  return [
    {
      gainMap,
      blobSrc,
      highResLoaded,
      error,
      isHighResImageRendered,
      currentScale,
      showScaleIndicator,
      isThumbnailLoaded,
      isLivePhotoPlaying,
    },
    {
      setGainMap,
      setBlobSrc,
      setHighResLoaded,
      setError,
      setIsHighResImageRendered,
      setCurrentScale,
      setShowScaleIndicator,
      setIsThumbnailLoaded,
      setIsLivePhotoPlaying,
    },
  ]
}

export const useImageLoader = (
  src: string,
  isCurrentImage: boolean,
  highResLoaded: boolean,
  error: boolean,
  onProgress?: (progress: number) => void,
  onError?: () => void,
  onBlobSrcChange?: (blobSrc: string | null) => void,
  loadingIndicatorRef?: React.RefObject<LoadingIndicatorRef | null>,
  setBlobSrc?: (src: string | null) => void,
  setHighResLoaded?: (loaded: boolean) => void,
  setError?: (error: boolean) => void,
  setIsHighResImageRendered?: (rendered: boolean) => void,
  setGainMap?: (gainMap: AppleGainMapSource | undefined) => void,
) => {
  const { t } = useTranslation()
  const imageLoaderManagerRef = useRef<ImageLoaderManager | null>(null)

  useEffect(() => {
    if (highResLoaded || error || !isCurrentImage) {
      return
    }

    // Create new image loader manager
    const imageLoaderManager = new ImageLoaderManager()
    imageLoaderManagerRef.current = imageLoaderManager

    let disposed = false
    function cleanup() {
      setGainMap?.(undefined)
      setHighResLoaded?.(false)
      setBlobSrc?.(null)
      setError?.(false)
      onBlobSrcChange?.(null)
      setIsHighResImageRendered?.(false)

      // Reset loading indicator
      loadingIndicatorRef?.current?.resetLoadingState()
    }

    const loadImage = async () => {
      try {
        const result = await imageLoaderManager.loadImage(src, {
          onProgress,
          onError,
          onLoadingStateUpdate: (state) => {
            loadingIndicatorRef?.current?.updateLoadingState(state)
          },
        })

        if (disposed) {
          return
        }
        setGainMap?.(result.gainMap)
        setBlobSrc?.(result.blobSrc)
        onBlobSrcChange?.(result.blobSrc)
        setHighResLoaded?.(true)
      }
      catch (loadError) {
        if (disposed) {
          return
        }
        console.error('Failed to load image:', loadError)
        setError?.(true)

        // 显示错误状态，而不是完全隐藏图片
        loadingIndicatorRef?.current?.updateLoadingState({
          isVisible: true,
          isError: true,
          errorMessage: t('photo.error.loading'),
          // Clearing the error re-runs this effect and loads the original again.
          onRetry: setError ? () => setError(false) : undefined,
        })
      }
    }

    cleanup()
    loadImage()

    return () => {
      disposed = true
      imageLoaderManager.cleanup()
    }
  }, [
    highResLoaded,
    error,
    onProgress,
    src,
    onError,
    isCurrentImage,
    onBlobSrcChange,
    loadingIndicatorRef,
    t,
    setBlobSrc,
    setGainMap,
    setHighResLoaded,
    setError,
    setIsHighResImageRendered,
  ])

  return imageLoaderManagerRef
}

export const useScaleIndicator = (
  onZoomChange?: (isZoomed: boolean) => void,
  setCurrentScale?: (scale: number) => void,
  setShowScaleIndicator?: (show: boolean) => void,
) => {
  const scaleIndicatorTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  const handleScaleChange = useCallback(
    (scale: number, isZoomed: boolean) => {
      // 更新缩放倍率并显示提示
      startTransition(() => {
        setCurrentScale?.(scale)
        setShowScaleIndicator?.(true)
      })

      // 清除之前的定时器
      if (scaleIndicatorTimeoutRef.current) {
        clearTimeout(scaleIndicatorTimeoutRef.current)
      }

      scaleIndicatorTimeoutRef.current = setTimeout(() => {
        setShowScaleIndicator?.(false)
      }, SHOW_SCALE_INDICATOR_DURATION)

      onZoomChange?.(isZoomed)
    },
    [onZoomChange, setCurrentScale, setShowScaleIndicator],
  )

  // WebGL Image Viewer 的缩放变化处理
  const onTransformed = useCallback(
    (originalScale: number, relativeScale: number) => {
      const isZoomed = Math.abs(relativeScale - 1) > 0.01
      handleScaleChange(originalScale, isZoomed)
    },
    [handleScaleChange],
  )

  return { onTransformed }
}

export const useLivePhotoControls = (
  isLivePhoto: boolean,
  isLivePhotoPlaying: boolean,
  livePhotoRef: React.RefObject<LivePhotoVideoHandle | null>,
) => {
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null)

  const handleLongPressStart = useCallback(
    (event?: React.SyntheticEvent) => {
      if (!isMobileDevice) {
        return
      }
      // Multi-touch is a pinch-zoom, not a long press: cancel the timer and stop any playback
      if (((event as React.TouchEvent | undefined)?.touches?.length ?? 0) > 1) {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current)
        }
        if (isLivePhotoPlaying) {
          livePhotoRef.current?.stop()
        }
        return
      }
      const playVideo = () => livePhotoRef.current?.play()
      if (!isLivePhoto || !livePhotoRef.current?.getIsVideoLoaded() || isLivePhotoPlaying) {
        return
      }
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
      }
      longPressTimerRef.current = setTimeout(playVideo, 200)
    },
    [isLivePhoto, isLivePhotoPlaying, livePhotoRef],
  )

  const handleLongPressEnd = useCallback(() => {
    if (!isMobileDevice) {
      return
    }
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
    }
    if (isLivePhotoPlaying) {
      livePhotoRef.current?.stop()
    }
  }, [isLivePhotoPlaying, livePhotoRef])

  return { handleLongPressStart, handleLongPressEnd }
}

export const useImageViewerLoadingState = (loadingIndicatorRef: React.RefObject<LoadingIndicatorRef | null>) => {
  const { t } = useTranslation()

  const handleImageLoadingStateChange = useCallback(
    (isLoading: boolean, state?: LoadingState, quality?: 'high' | 'medium' | 'low' | 'unknown') => {
      let message = ''

      if (state === LoadingState.CREATE_TEXTURE) {
        message = t('photo.webgl.creatingTexture')
      }
      else if (state === LoadingState.IMAGE_LOADING) {
        message = t('photo.webgl.loadingImage')
      }

      loadingIndicatorRef.current?.updateLoadingState({
        isVisible: isLoading,
        isWebGLLoading: isLoading,
        webglMessage: message,
        webglQuality: quality,
      })
    },
    [t, loadingIndicatorRef],
  )

  return handleImageLoadingStateChange
}

export const createContextMenuItems = (blobSrc: string, alt: string, t: TFunction<'app', undefined>) => [
  new MenuItemText({
    label: t('photo.copy.image'),
    click: async () => {
      const loadingToast = toast.loading(t('photo.copying'))

      try {
        // Create a canvas to convert the image to PNG
        const img = new Image()
        img.crossOrigin = 'anonymous'

        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = blobSrc
        })

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight

        ctx?.drawImage(img, 0, 0)

        // Convert to PNG blob
        await new Promise<void>((resolve, reject) => {
          canvas.toBlob(async (pngBlob) => {
            try {
              if (pngBlob) {
                await navigator.clipboard.write([
                  new ClipboardItem({
                    'image/png': pngBlob,
                  }),
                ])
                resolve()
              }
              else {
                reject(new Error('Failed to convert image to PNG'))
              }
            }
            catch (error) {
              reject(error)
            }
          }, 'image/png')
        })

        toast.dismiss(loadingToast)
        toast.success(t('photo.copy.success'))
      }
      catch (error) {
        console.error('Failed to copy image:', error)

        // Fallback: try to copy the original blob
        try {
          const blob = await fetch(blobSrc).then(res => res.blob())
          await navigator.clipboard.write([
            new ClipboardItem({
              [blob.type]: blob,
            }),
          ])
          toast.dismiss(loadingToast)
          toast.success(t('photo.copy.success'))
        }
        catch (fallbackError) {
          console.error('Fallback copy also failed:', fallbackError)
          toast.dismiss(loadingToast)
          toast.error(t('photo.copy.error'))
        }
      }
    },
  }),
  MenuItemSeparator.default,
  new MenuItemText({
    label: t('photo.download'),
    click: () => {
      const a = document.createElement('a')
      a.href = blobSrc
      a.download = alt
      a.click()
    },
  }),
]
