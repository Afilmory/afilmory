import { photoLoader } from '@afilmory/data'
import { useAtomValue } from 'jotai'
import { use, useCallback, useMemo } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'

import type { DateRangeFilter } from '~/atoms/app'
import { gallerySettingAtom } from '~/atoms/app'
import { setViewer, viewerAtom } from '~/atoms/viewer'
import { jotaiStore } from '~/lib/jotai'
import { trackView } from '~/lib/tracker'
import type { GalleryFilters } from '~/modules/gallery/filters/facets'
import { photoMatches } from '~/modules/gallery/filters/facets'
import { PhotosContext } from '~/providers/photos-provider'

const data = photoLoader.getPhotos()

// 抽取照片筛选和排序逻辑为独立函数
// Note: filter uses parsed-instant comparison via getPhotoDateMs, while sort
// below uses a lexical string compare. For well-formed ISO/EXIF datetimes the
// two orderings agree; they may diverge for EXIF strings carrying explicit
// timezone offsets — filter intentionally honors viewer-local calendar day.
const filterAndSortPhotos = (
  selectedTags: string[],
  selectedCameras: string[],
  selectedLenses: string[],
  selectedRatings: number | null,
  selectedDateRange: DateRangeFilter | null,
  sortOrder: 'asc' | 'desc',
  tagFilterMode: 'union' | 'intersection' = 'union',
) => {
  const filters: GalleryFilters = {
    tags: selectedTags,
    tagMode: tagFilterMode,
    cameras: selectedCameras,
    lenses: selectedLenses,
    minRating: selectedRatings,
    dateRange: selectedDateRange,
  }
  const filteredPhotos = data.filter(photo => photoMatches(photo, filters))

  // 然后排序
  const sortedPhotos = filteredPhotos.toSorted((a, b) => {
    let aDateStr = ''
    let bDateStr = ''

    if (a.exif && a.exif.DateTimeOriginal) {
      aDateStr = a.exif.DateTimeOriginal as unknown as string
    }
    else {
      aDateStr = a.lastModified
    }

    if (b.exif && b.exif.DateTimeOriginal) {
      bDateStr = b.exif.DateTimeOriginal as unknown as string
    }
    else {
      bDateStr = b.lastModified
    }

    return sortOrder === 'asc' ? aDateStr.localeCompare(bDateStr) : bDateStr.localeCompare(aDateStr)
  })

  return sortedPhotos
}

// 提供一个 getter 函数供非 UI 组件使用
export const getFilteredPhotos = () => {
  // 直接从 jotaiStore 中读取当前状态
  const currentGallerySetting = jotaiStore.get(gallerySettingAtom)
  return filterAndSortPhotos(
    currentGallerySetting.selectedTags,
    currentGallerySetting.selectedCameras,
    currentGallerySetting.selectedLenses,
    currentGallerySetting.selectedRatings,
    currentGallerySetting.selectedDateRange,
    currentGallerySetting.sortOrder,
    currentGallerySetting.tagFilterMode,
  )
}

export const usePhotos = () => {
  const {
    sortOrder,
    selectedTags,
    selectedCameras,
    selectedLenses,
    selectedRatings,
    selectedDateRange,
    tagFilterMode,
  } = useAtomValue(gallerySettingAtom)

  const masonryItems = useMemo(() => {
    return filterAndSortPhotos(
      selectedTags,
      selectedCameras,
      selectedLenses,
      selectedRatings,
      selectedDateRange,
      sortOrder,
      tagFilterMode,
    )
  }, [sortOrder, selectedTags, selectedCameras, selectedLenses, selectedRatings, selectedDateRange, tagFilterMode])

  return masonryItems
}

export const useContextPhotos = () => {
  const photos = use(PhotosContext)
  if (!photos) {
    throw new Error('PhotosContext is not initialized')
  }
  return photos
}

export const usePhotoViewer = () => {
  const photos = usePhotos()
  const navigate = useNavigate()
  const location = useLocation()
  const { photoId: urlPhotoId } = useParams()
  const viewerState = useAtomValue(viewerAtom)

  // Derive isOpen from URL params - viewer is open if a photoId param is present
  const isOpen = !!urlPhotoId

  // Derive currentIndex from URL photo ID
  const currentIndex = useMemo(() => {
    if (!urlPhotoId) {
      return viewerState.photoId ? photos.findIndex(p => p.id === viewerState.photoId) : 0
    }
    const index = photos.findIndex(p => p.id === urlPhotoId)
    return index !== -1 ? index : 0
  }, [urlPhotoId, photos, viewerState.photoId])

  const openViewer = useCallback(
    (index: number, element?: HTMLElement) => {
      const photo = photos[index]
      if (!photo) {
        return
      }

      setViewer(prev => ({
        ...prev,
        isOpen: true,
        openInstanceId: prev.openInstanceId + 1,
        pendingCloseInstanceId: null,
        photoId: photo.id,
        triggerElement: element || null,
      }))

      // Navigate to photo URL (creates history entry)
      navigate(`/photos/${photo.id}${location.search}`)

      // 防止背景滚动
      document.body.style.overflow = 'hidden'

      trackView(photo.id)
    },
    [photos, navigate, location.search],
  )

  const closeViewer = useCallback(() => {
    setViewer(prev => ({
      ...prev,
      isOpen: false,
      pendingCloseInstanceId: null,
      triggerElement: null,
    }))

    // Navigate back to gallery (creates history entry)
    // Check if we're on the map path to preserve it
    const isMapPath = location.pathname.includes('/map')
    if (isMapPath) {
      navigate(`/map${location.search}`)
    }
    else {
      navigate(`/${location.search}`)
    }

    // 恢复背景滚动
    document.body.style.overflow = ''
  }, [navigate, location.search, location.pathname])

  const goToIndex = useCallback(
    (index: number) => {
      if (index >= 0 && index < photos.length) {
        const photo = photos[index]

        // Skip if URL already points to this photo (prevents loop on browser back/forward)
        if (urlPhotoId === photo.id) {
          return
        }

        setViewer(prev => ({
          ...prev,
          photoId: photo.id,
        }))

        // Create history entry for each photo navigation to support browser back/forward
        navigate(`/photos/${photo.id}${location.search}`)

        trackView(photo.id)
      }
    },
    [photos, navigate, location.search, urlPhotoId],
  )

  return {
    isOpen,
    currentIndex,
    triggerElement: viewerState.triggerElement,
    openViewer,
    closeViewer,
    goToIndex,
  }
}
