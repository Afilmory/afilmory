import { useScrollViewElement } from '@afilmory/ui'
import { VIEWER_TRANSITION_TRIGGER_ATTRIBUTE } from '@afilmory/viewer-motion'
import { useAtomValue } from 'jotai'
import { useEffect, useRef } from 'react'

import { viewerAtom } from '~/atoms/viewer'

import type { PhotoSection } from './group-photos'
import { scrollGalleryBy, viewportBand } from './scroll-viewport'
import { SECTION_GAP, sectionRows } from './section-layout'
import { SECTION_HEADER_HEIGHT } from './SectionHeader'
import type { HomeLayout } from './view-state'
import { rowCenterOfItem } from './visible-rows'

interface ReturnOptions {
  container: HTMLElement | null
  sections: PhotoSection[]
  layout: HomeLayout
  width: number
  isMobile: boolean
}

/** Where the photo sits, in client coordinates: its cell when rendered, else its row (sheet) or its section (masonry). */
const locatePhoto = ({ container, sections, layout, width, isMobile }: ReturnOptions, photoId: string) => {
  if (!container) {
    return null
  }
  const cell = container.querySelector<HTMLElement>(`[${VIEWER_TRANSITION_TRIGGER_ATTRIBUTE}="${CSS.escape(photoId)}"]`)
  if (cell) {
    const rect = cell.getBoundingClientRect()
    return { top: rect.top, bottom: rect.bottom }
  }
  const section = sections.find(item => item.photos.some(photo => photo.id === photoId))
  const node = section && container.querySelector<HTMLElement>(`[data-section="${CSS.escape(section.key)}"]`)
  if (!section || !node) {
    return null
  }
  const rect = node.getBoundingClientRect()
  const index = section.photos.findIndex(photo => photo.id === photoId)
  const center = rowCenterOfItem(sectionRows(section, layout, width, isMobile), SECTION_GAP, index)
  const y = center === null ? rect.top + rect.height / 2 : rect.top + SECTION_HEADER_HEIGHT + center
  return { top: y, bottom: y }
}

/** Closing the viewer (button, swipe or browser back) brings the gallery back to the photo that was being viewed. */
export const useReturnToViewedPhoto = (options: ReturnOptions) => {
  const scrollElement = useScrollViewElement()
  const viewer = useAtomValue(viewerAtom)
  const wasOpenRef = useRef(viewer.isOpen)
  const optionsRef = useRef(options)
  optionsRef.current = options

  useEffect(() => {
    const closed = wasOpenRef.current && !viewer.isOpen
    wasOpenRef.current = viewer.isOpen
    const { photoId } = viewer
    if (!closed || !photoId) {
      return
    }
    // Wait for the viewer route to unmount and release the scroll lock.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const place = locatePhoto(optionsRef.current, photoId)
        if (!place) {
          return
        }
        const band = viewportBand(scrollElement)
        if (place.bottom > band.top && place.top < band.bottom && place.bottom - place.top > 0) {
          return
        }
        scrollGalleryBy(scrollElement, (place.top + place.bottom) / 2 - (band.top + band.bottom) / 2)
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [viewer, scrollElement])
}
