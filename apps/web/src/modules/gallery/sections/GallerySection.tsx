import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ContactSheetSection } from './ContactSheetSection'
import type { PhotoSection } from './group-photos'
import { rowsHeight } from './justify-rows'
import { SECTION_GAP, sectionRows } from './section-layout'
import { formatSectionDate } from './section-title'
import { SECTION_HEADER_HEIGHT, SectionHeader } from './SectionHeader'
import { useNearViewport } from './useNearViewport'

interface GallerySectionProps {
  section: PhotoSection
  width: number
  isMobile: boolean
}

export const GallerySection = ({ section, width, isMobile }: GallerySectionProps) => {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const near = useNearViewport(element)
  const { t, i18n } = useTranslation()
  const title = formatSectionDate(section, i18n.language) ?? t('gallery.section.undated')

  const rows = useMemo(() => sectionRows(section, width, isMobile), [section, width, isMobile])
  // Off-screen sections keep their height so the scroll position stays stable while they are unmounted.
  const bodyHeight = useMemo(() => rowsHeight(rows, SECTION_GAP), [rows])

  return (
    <section
      ref={setElement}
      data-section={section.key}
      data-section-title={title}
      style={{ minHeight: SECTION_HEADER_HEIGHT + bodyHeight }}
    >
      <SectionHeader section={section} />
      {near && <ContactSheetSection section={section} rows={rows} />}
    </section>
  )
}
