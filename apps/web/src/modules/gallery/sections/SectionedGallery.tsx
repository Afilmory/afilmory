import { useEffect, useMemo, useState } from 'react'

import { useMobile } from '~/hooks/useMobile'
import type { PhotoManifest } from '~/types/photo'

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

  return (
    <div ref={setElement} className="flex flex-col gap-2 px-1 lg:gap-4 lg:px-4">
      {width > 0
        && sections.map(section => (
          <GallerySection key={section.key} section={section} layout={layout} width={width} isMobile={isMobile} />
        ))}
    </div>
  )
}
