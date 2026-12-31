import { useCallback, useEffect, useRef, useState } from 'react'

import { isMobileDevice } from '~/lib/device-viewport'
import { ImageLoaderManager } from '~/lib/image-loader-manager'
import type { PhotoManifest } from '~/types/photo'

type VideoSource = Parameters<ImageLoaderManager['processVideo']>[0]

const videoSourceOf = (photo: PhotoManifest): VideoSource => {
  const { video } = photo
  if (video?.type === 'motion-photo') {
    return {
      type: 'motion-photo',
      imageUrl: photo.originalUrl,
      offset: video.offset,
      size: video.size,
      presentationTimestamp: video.presentationTimestamp,
    }
  }
  if (video?.type === 'live-photo') {
    return { type: 'live-photo', videoUrl: video.videoUrl }
  }
  return { type: 'none' }
}

const HOVER_DELAY_MS = 200

/** Live Photo / Motion Photo: prepare the clip once the still has loaded, play it while the pointer rests on the cell (desktop). */
export const useLivePhotoPreview = (photo: PhotoManifest, imageLoaded: boolean) => {
  const hasVideo = photo.video !== undefined
  const videoRef = useRef<HTMLVideoElement>(null)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [ready, setReady] = useState(false)
  const [converting, setConverting] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const element = videoRef.current
    const source = videoSourceOf(photo)
    if (source.type === 'none' || !imageLoaded || ready || !element) {
      return
    }
    const manager = new ImageLoaderManager()
    let cancelled = false
    setConverting(true)
    manager
      .processVideo(source, element)
      .then(() => !cancelled && setReady(true))
      .catch((cause: unknown) => {
        console.error('Failed to process video:', cause)
        if (!cancelled) {
          setError(cause instanceof Error ? cause : new Error(String(cause)))
        }
      })
      .finally(() => !cancelled && setConverting(false))
    return () => {
      cancelled = true
      manager.cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the clip is prepared once per photo
  }, [photo.id, imageLoaded])

  const clearTimer = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current)
      hoverTimerRef.current = null
    }
  }

  useEffect(() => clearTimer, [])

  const onPointerEnter = useCallback(() => {
    if (isMobileDevice || !ready || playing) {
      return
    }
    hoverTimerRef.current = setTimeout(() => {
      const video = videoRef.current
      if (!video) {
        return
      }
      setPlaying(true)
      video.currentTime = 0
      void video.play()
    }, HOVER_DELAY_MS)
  }, [ready, playing])

  const onPointerLeave = useCallback(() => {
    clearTimer()
    if (!playing) {
      return
    }
    setPlaying(false)
    const video = videoRef.current
    if (video) {
      video.pause()
      video.currentTime = 0
    }
  }, [playing])

  const onEnded = useCallback(() => setPlaying(false), [])

  return { hasVideo, videoRef, converting, error, playing, onPointerEnter, onPointerLeave, onEnded }
}
