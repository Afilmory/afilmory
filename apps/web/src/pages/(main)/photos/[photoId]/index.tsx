import { photoLoader } from '@afilmory/data'
import { RootPortal, RootPortalProvider } from '@afilmory/ui'
import clsx from 'clsx'
import { useAtomValue } from 'jotai'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { RemoveScroll } from 'react-remove-scroll'
import { useLocation, useNavigate, useParams } from 'react-router'

import { isHydrationEnded } from '~/atoms/hydration'
import { setViewer, viewerAtom } from '~/atoms/viewer'
import { NotFound } from '~/components/common/NotFound'
import { siteConfig } from '~/config'
import { useContextPhotos, usePhotoViewer } from '~/hooks/usePhotoViewer'
import { useTitle } from '~/hooks/useTitle'
import { photoTextAccentOrNull } from '~/lib/accent-hue'
import { deriveAccentFromSources } from '~/lib/color'
import { PhotoViewer } from '~/modules/viewer'
import { PhotoGone } from '~/modules/viewer/PhotoGone'
import { resolveViewerTarget, stripFilterParams } from '~/modules/viewer/resolve-viewer-target'

// The opening photo puts its accent on the document; a photo without one falls back to the site accent, not to that.
const SITE_ACCENT = siteConfig.accentColor || '#86c9ae'

export const Component = () => {
  const photoViewer = usePhotoViewer()
  const viewerState = useAtomValue(viewerAtom)
  const photos = useContextPhotos()
  const [disableEntryTransition] = useState(() => !isHydrationEnded())
  const { photoId = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const visibleIds = useMemo(() => photos.map(photo => photo.id), [photos])
  const allIds = useMemo(() => photoLoader.getPhotos().map(photo => photo.id), [])
  const target = resolveViewerTarget(visibleIds, allIds, photoId)

  // A shared link can point at a photo the URL filters hide: drop the filters and open it.
  useEffect(() => {
    if (target !== 'filtered-out') {
      return
    }
    navigate(`/photos/${photoId}${stripFilterParams(location.search)}`, { replace: true })
  }, [target, photoId, location.search, navigate])

  const [ref, setRef] = useState<HTMLElement | null>(null)
  const rootPortalValue = useMemo(
    () => ({
      to: ref as HTMLElement,
    }),
    [ref],
  )
  useTitle(photos[photoViewer.currentIndex]?.title || 'Not Found')

  const [accentColor, setAccentColor] = useState<string | null>(null)

  // Track closing state to allow exit animation before navigation.
  // isCloseActiveRef is set when a close is requested and cleared when the
  // photo route changes, so a stale animation completion cannot navigate away.
  const [isClosing, setIsClosing] = useState(false)
  const closeViewerRef = useRef(photoViewer.closeViewer)
  closeViewerRef.current = photoViewer.closeViewer
  const isCloseActiveRef = useRef(false)

  // Cancel a pending close when the viewed photo changes (e.g. browser back/forward)
  useEffect(() => {
    if (isClosing) {
      isCloseActiveRef.current = false
      setIsClosing(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoViewer.currentIndex])

  const handleClose = useCallback(() => {
    isCloseActiveRef.current = true
    setIsClosing(true)
  }, [])

  const handleExitComplete = useCallback(() => {
    if (isCloseActiveRef.current) {
      isCloseActiveRef.current = false
      // Navigate away — the component unmounts so no need to reset isClosing.
      // Resetting it before navigation would momentarily flip isOpen back to true
      // (the URL still has the photoId), causing the backdrop to flash.
      closeViewerRef.current()
    }
    else {
      setIsClosing(false)
    }
  }, [])

  useEffect(() => {
    if (!photoViewer.isOpen || isClosing) {
      return
    }
    if (viewerState.pendingCloseInstanceId == null) {
      return
    }
    if (viewerState.pendingCloseInstanceId !== viewerState.openInstanceId) {
      return
    }

    setViewer((prev) => {
      if (prev.pendingCloseInstanceId !== viewerState.pendingCloseInstanceId) {
        return prev
      }

      return {
        ...prev,
        pendingCloseInstanceId: null,
      }
    })

    handleClose()
  }, [handleClose, isClosing, photoViewer.isOpen, viewerState.openInstanceId, viewerState.pendingCloseInstanceId])

  useEffect(() => {
    const current = photos[photoViewer.currentIndex]
    if (!current) {
      return
    }

    let isCancelled = false

    ;(async () => {
      try {
        const color = await deriveAccentFromSources({
          thumbHash: current.thumbHash,
          thumbnailUrl: current.thumbnailUrl,
        })
        if (!isCancelled) {
          const $css = document.createElement('style')
          $css.textContent = `
         * {
             transition: color 0.2s ease-in-out, background-color 0.2s ease-in-out;
            }
          `
          document.head.append($css)

          setTimeout(() => {
            $css.remove()
          }, 100)

          setAccentColor(photoTextAccentOrNull(color))
        }
      }
      catch {
        if (!isCancelled) {
          setAccentColor(null)
        }
      }
    })()

    return () => {
      isCancelled = true
    }
  }, [photoViewer.currentIndex, photos])

  if (target === 'missing') {
    return <PhotoGone />
  }

  if (target === 'filtered-out') {
    return null
  }

  if (!photos[photoViewer.currentIndex]) {
    return <NotFound />
  }

  const isOpen = photoViewer.isOpen && !isClosing

  return (
    <RootPortal>
      <RootPortalProvider value={rootPortalValue}>
        <RemoveScroll
          style={
            {
              '--color-accent': accentColor ?? SITE_ACCENT,
            } as React.CSSProperties
          }
          ref={setRef}
          className={clsx(isOpen ? 'fixed inset-0 z-9999' : 'pointer-events-none fixed inset-0 z-40')}
        >
          <PhotoViewer
            photos={photos}
            currentIndex={photoViewer.currentIndex}
            isOpen={isOpen}
            triggerElement={photoViewer.triggerElement}
            disableEntryTransition={disableEntryTransition}
            onClose={handleClose}
            onIndexChange={photoViewer.goToIndex}
            onExitComplete={handleExitComplete}
          />
        </RemoveScroll>
      </RootPortalProvider>
    </RootPortal>
  )
}
