import { useScrollViewElement } from '@afilmory/ui'
import { useSetAtom } from 'jotai'
import { useEffect, useMemo, useState } from 'react'

import { useMobile } from '~/hooks/useMobile'
import type { PhotoManifest } from '~/types/photo'

import { currentSectionTitleAtom } from './current-section'
import { GallerySection } from './GallerySection'
import type { GalleryScale } from './group-photos'
import { groupPhotosByScale } from './group-photos'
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
    let frame = 0
    const update = () => {
      frame = 0
      const top = Math.max(scrollElement?.scrollTop ?? 0, window.scrollY)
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
    const onScroll = () => {
      frame ||= requestAnimationFrame(update)
    }
    const targets: (HTMLElement | Window)[] = [window]
    if (scrollElement && scrollElement !== document.body) {
      targets.push(scrollElement)
    }
    for (const target of targets) {
      target.addEventListener('scroll', onScroll, { passive: true })
    }
    update()
    return () => {
      for (const target of targets) {
        target.removeEventListener('scroll', onScroll)
      }
      cancelAnimationFrame(frame)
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

  return (
    <div ref={setElement} className="flex flex-col gap-2 px-1 lg:gap-4 lg:px-4">
      {width > 0
        && sections.map(section => (
          <GallerySection key={section.key} section={section} layout={layout} width={width} isMobile={isMobile} />
        ))}
    </div>
  )
}
