import { useTranslation } from 'react-i18next'

import type { PhotoSection } from './group-photos'
import { formatSectionDate } from './section-title'

export const SECTION_HEADER_HEIGHT = 44

export const SectionHeader = ({ section }: { section: PhotoSection }) => {
  const { t, i18n } = useTranslation()
  const date = formatSectionDate(section, i18n.language) ?? t('gallery.section.undated')
  const camera
    = section.camera && section.cameraCount > 1
      ? t('gallery.section.cameras', { camera: section.camera, count: section.cameraCount - 1 })
      : section.camera

  return (
    <header
      className="flex items-baseline gap-2 px-1 lg:px-0"
      style={{ height: SECTION_HEADER_HEIGHT, paddingTop: 14 }}
    >
      <h2 className="text-text text-sm font-semibold lg:text-base">{date}</h2>
      <p className="text-text-tertiary truncate text-xs lg:text-sm">
        {[section.place, camera, t('gallery.section.count', { count: section.count })].filter(Boolean).join(' · ')}
      </p>
    </header>
  )
}
