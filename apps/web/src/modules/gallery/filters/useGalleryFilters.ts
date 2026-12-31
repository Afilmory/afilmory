import { useAtom } from 'jotai'
import { useCallback, useMemo } from 'react'

import type { DateRangeFilter } from '~/atoms/app'
import { gallerySettingAtom } from '~/atoms/app'

import type { GalleryFilters } from './facets'

type ListKey = 'selectedTags' | 'selectedCameras' | 'selectedLenses'

/** The visitor's current filters as one object, with the actions the filter panel and title need. */
export const useGalleryFilters = () => {
  const [settings, setSettings] = useAtom(gallerySettingAtom)

  const filters = useMemo<GalleryFilters>(
    () => ({
      tags: settings.selectedTags,
      tagMode: settings.tagFilterMode,
      cameras: settings.selectedCameras,
      lenses: settings.selectedLenses,
      minRating: settings.selectedRatings,
      dateRange: settings.selectedDateRange,
    }),
    [settings],
  )

  const toggle = useCallback(
    (key: ListKey, value: string) =>
      setSettings(prev => ({
        ...prev,
        [key]: prev[key].includes(value) ? prev[key].filter(item => item !== value) : [...prev[key], value],
      })),
    [setSettings],
  )

  const actions = useMemo(
    () => ({
      toggleTag: (tag: string) => toggle('selectedTags', tag),
      toggleCamera: (camera: string) => toggle('selectedCameras', camera),
      toggleLens: (lens: string) => toggle('selectedLenses', lens),
      setTagMode: (mode: 'union' | 'intersection') => setSettings(prev => ({ ...prev, tagFilterMode: mode })),
      setMinRating: (rating: number | null) => setSettings(prev => ({ ...prev, selectedRatings: rating })),
      setDateRange: (range: DateRangeFilter | null) => setSettings(prev => ({ ...prev, selectedDateRange: range })),
      clearAll: () =>
        setSettings(prev => ({
          ...prev,
          selectedTags: [],
          selectedCameras: [],
          selectedLenses: [],
          selectedRatings: null,
          selectedDateRange: null,
          tagFilterMode: 'union',
        })),
    }),
    [toggle, setSettings],
  )

  const activeCount
    = filters.tags.length
      + filters.cameras.length
      + filters.lenses.length
      + (filters.minRating === null ? 0 : 1)
      + (filters.dateRange ? 1 : 0)

  return { filters, activeCount, ...actions }
}
