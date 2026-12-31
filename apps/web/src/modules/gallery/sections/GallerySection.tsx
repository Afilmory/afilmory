import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MasonryView } from '../MasonryView'
import { ContactSheetSection } from './ContactSheetSection'
import type { PhotoSection } from './group-photos'
import { estimateMasonryHeight, rowsHeight } from './justify-rows'
import { MASONRY_COLUMN_WIDTH, SECTION_GAP, sectionRows } from './section-layout'
import { formatSectionDate } from './section-title'
import { SECTION_HEADER_HEIGHT, SectionHeader } from './SectionHeader'
import { useNearViewport } from './useNearViewport'
import type { HomeLayout } from './view-state'

interface GallerySectionProps {
  section: PhotoSection
  layout: HomeLayout
  width: number
  isMobile: boolean
}

export const GallerySection = ({ section, layout, width, isMobile }: GallerySectionProps) => {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const near = useNearViewport(element)
  const device = isMobile ? 'mobile' : 'desktop'
  const { t, i18n } = useTranslation()
  const title = formatSectionDate(section, i18n.language) ?? t('gallery.section.undated')

  const rows = useMemo(() => sectionRows(section, layout, width, isMobile), [layout, section, width, isMobile])

  // Off-screen sections keep their height so the scroll position stays stable while they are unmounted.
  const bodyHeight = useMemo(
    () =>
      layout === 'sheet'
        ? rowsHeight(rows, SECTION_GAP)
        : estimateMasonryHeight(
            section.photos.map(photo => photo.aspectRatio),
            width,
            MASONRY_COLUMN_WIDTH[device],
            SECTION_GAP,
          ),
    [layout, rows, section, width, device],
  )

  return (
    <section
      ref={setElement}
      data-section={section.key}
      data-section-title={title}
      style={{ minHeight: SECTION_HEADER_HEIGHT + bodyHeight }}
    >
      <SectionHeader section={section} />
      {near
        && (layout === 'sheet' ? (
          <ContactSheetSection section={section} rows={rows} />
        ) : (
          <MasonryView photos={section.photos} />
        ))}
    </section>
  )
}
