import type { DateRangeFilter } from '~/atoms/app'
import type { PhotoManifest } from '~/types/photo'

import { getPhotoDateMs, getRangeEndMs, getRangeStartMs } from '../dateRangeUtils'

export interface GalleryFilters {
  tags: string[]
  tagMode: 'union' | 'intersection'
  cameras: string[]
  lenses: string[]
  minRating: number | null
  dateRange: DateRangeFilter | null
}

export type FacetKey = 'tags' | 'cameras' | 'lenses' | 'minRating' | 'dateRange'

export const EMPTY_FILTERS: GalleryFilters = {
  tags: [],
  tagMode: 'union',
  cameras: [],
  lenses: [],
  minRating: null,
  dateRange: null,
}

export const cameraName = (photo: PhotoManifest) =>
  photo.exif?.Make && photo.exif?.Model ? `${photo.exif.Make.trim()} ${photo.exif.Model.trim()}` : null

export const lensName = (photo: PhotoManifest) => {
  const model = photo.exif?.LensModel?.trim()
  if (!model) {
    return null
  }
  const make = photo.exif?.LensMake?.trim()
  return make ? `${make} ${model}` : model
}

/** Whether a photo passes the filters; `skip` ignores one facet (for counting that facet's options). */
export const photoMatches = (photo: PhotoManifest, filters: GalleryFilters, skip?: FacetKey) => {
  if (skip !== 'tags' && filters.tags.length > 0) {
    const hit
      = filters.tagMode === 'intersection'
        ? filters.tags.every(tag => photo.tags.includes(tag))
        : filters.tags.some(tag => photo.tags.includes(tag))
    if (!hit) {
      return false
    }
  }
  if (skip !== 'cameras' && filters.cameras.length > 0) {
    const name = cameraName(photo)
    if (!name || !filters.cameras.includes(name)) {
      return false
    }
  }
  if (skip !== 'lenses' && filters.lenses.length > 0) {
    const name = lensName(photo)
    if (!name || !filters.lenses.includes(name)) {
      return false
    }
  }
  if (skip !== 'minRating' && filters.minRating !== null && (photo.exif?.Rating ?? 0) < filters.minRating) {
    return false
  }
  if (skip !== 'dateRange' && filters.dateRange && (filters.dateRange.from || filters.dateRange.to)) {
    const ms = getPhotoDateMs(photo)
    if (ms === null) {
      return false
    }
    const min = filters.dateRange.from ? getRangeStartMs(filters.dateRange.from) : -Infinity
    const max = filters.dateRange.to ? getRangeEndMs(filters.dateRange.to) : Infinity
    if (ms < min || ms > max) {
      return false
    }
  }
  return true
}

const sortedCounts = (counts: Map<string, number>) =>
  [...counts].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

/** For each option of each facet, how many photos it would show alongside the other active facets. */
export const facetCounts = (photos: readonly PhotoManifest[], filters: GalleryFilters) => {
  const tags = new Map<string, number>()
  const cameras = new Map<string, number>()
  const lenses = new Map<string, number>()
  const ratings = [0, 0, 0, 0, 0]

  const bump = (map: Map<string, number>, key: string | null) => {
    if (key) {
      map.set(key, (map.get(key) ?? 0) + 1)
    }
  }

  for (const photo of photos) {
    if (photoMatches(photo, filters, 'tags')) {
      for (const tag of photo.tags) {
        bump(tags, tag)
      }
    }
    if (photoMatches(photo, filters, 'cameras')) {
      bump(cameras, cameraName(photo))
    }
    if (photoMatches(photo, filters, 'lenses')) {
      bump(lenses, lensName(photo))
    }
    if (photoMatches(photo, filters, 'minRating')) {
      const rating = photo.exif?.Rating ?? 0
      for (let r = 1; r <= Math.min(5, rating); r++) {
        ratings[r - 1]++
      }
    }
  }

  return {
    tags: sortedCounts(tags),
    cameras: sortedCounts(cameras),
    lenses: sortedCounts(lenses),
    ratings: ratings.map((count, i) => [i + 1, count] as [number, number]),
  }
}
