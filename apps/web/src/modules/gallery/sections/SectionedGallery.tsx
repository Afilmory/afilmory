import { useScrollViewElement } from '@afilmory/ui'
import { useSetAtom } from 'jotai'
import { useEffect, useMemo, useState } from 'react'

import { useMobile } from '~/hooks/useMobile'
import type { PhotoManifest } from '~/types/photo'

import { currentSectionTitleAtom } from './current-section'
import { GallerySection } from './GallerySection'
import type { GalleryScale } from './group-photos'
import { groupPhotosByScale } from './group-photos'
import { subscribeGalleryScroll } from './scroll-viewport'
import { useReturnToViewedPhoto } from './useReturnToViewedPhoto'
import type { HomeLayout } from './view-state'

const useElementWidth = (element: HTMLElement | null) => {
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return width
}

const HEADER_LINE = 64
const SHOW_TITLE_AFTER = 160

/** Publish the title of the section under the header, for the header to show while scrolling. */
const useTrackCurrentSection = (container: HTMLElement | null) => {
  const scrollElement = useScrollViewElement()
  const setTitle = useSetAtom(currentSectionTitleAtom)

  useEffect(() => {
    if (!container) {
      return
    }
    const update = () => {
      const top = Math.max(scrollElement?.scrollTop ?? 0, window.scrollY, document.body.scrollTop)
      if (top < SHOW_TITLE_AFTER) {
        setTitle(null)
        return
      }
      for (const node of container.querySelectorAll<HTMLElement>('[data-section-title]')) {
        if (node.getBoundingClientRect().bottom > HEADER_LINE) {
          setTitle(node.dataset.sectionTitle ?? null)
          return
        }
      }
    }
    update()
    const unsubscribe = subscribeGalleryScroll(scrollElement, update)
    return () => {
      unsubscribe()
      setTitle(null)
    }
  }, [container, scrollElement, setTitle])
}

interface SectionedGalleryProps {
  photos: PhotoManifest[]
  scale: GalleryScale
  layout: HomeLayout
}

export const SectionedGallery = ({ photos, scale, layout }: SectionedGalleryProps) => {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const width = useElementWidth(element)
  const isMobile = useMobile()
  const sections = useMemo(() => groupPhotosByScale(photos, scale), [photos, scale])
  useTrackCurrentSection(element)
  useReturnToViewedPhoto({ container: element, sections, layout, width, isMobile })

  return (
    <div ref={setElement} className="flex flex-col gap-2 px-1 lg:gap-4 lg:px-4">
      {width > 0
        && sections.map(section => (
          <GallerySection key={section.key} section={section} layout={layout} width={width} isMobile={isMobile} />
        ))}
    </div>
  )
}
