import { atom } from 'jotai'

export type GallerySortBy = 'date'
export type GallerySortOrder = 'asc' | 'desc'
export type GalleryViewMode = 'sheet' | 'canvas'

export interface DateRangeFilter {
  from: string | null
  to: string | null
}

export const gallerySettingAtom = atom({
  sortBy: 'date' as GallerySortBy,
  sortOrder: 'desc' as GallerySortOrder,
  selectedTags: [] as string[],
  selectedCameras: [] as string[], // Selected camera display names
  selectedLenses: [] as string[], // Selected lens display names
  selectedRatings: null as number | null, // Selected minimum rating threshold
  selectedDateRange: null as DateRangeFilter | null,
  tagFilterMode: 'union' as 'union' | 'intersection', // Tag filtering logic mode

  viewMode: 'sheet' as GalleryViewMode,
})

export const isExiftoolLoadedAtom = atom(false)

// Command Palette state
export const isCommandPaletteOpenAtom = atom(false)
