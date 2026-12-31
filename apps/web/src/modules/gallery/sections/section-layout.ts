import type { GalleryScale, PhotoSection } from './group-photos'
import { justifyRows } from './justify-rows'

export const SECTION_GAP = 4

const TARGET_ROW_HEIGHT: Record<GalleryScale, { desktop: number, mobile: number }> = {
  day: { desktop: 240, mobile: 150 },
  month: { desktop: 170, mobile: 110 },
  year: { desktop: 120, mobile: 80 },
}

export const sectionRows = (section: PhotoSection, width: number, isMobile: boolean) =>
  justifyRows(
    section.photos.map(photo => photo.aspectRatio),
    width,
    TARGET_ROW_HEIGHT[section.scale][isMobile ? 'mobile' : 'desktop'],
    SECTION_GAP,
  )
