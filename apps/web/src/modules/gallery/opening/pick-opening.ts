import type { PhotoManifest } from '~/types/photo'

import { captureLocalMs, getCaptureTime } from '../capture-time'

/** The photos the opening frame may show: the top-rated ones, landscape first on wide screens. */
export const openingPool = (photos: readonly PhotoManifest[], preferLandscape: boolean) => {
  const maxRating = Math.max(0, ...photos.map(photo => photo.exif?.Rating ?? 0))
  let pool = maxRating > 0 ? photos.filter(photo => (photo.exif?.Rating ?? 0) === maxRating) : [...photos]
  if (preferLandscape) {
    const landscape = pool.filter(photo => photo.aspectRatio >= 1)
    if (landscape.length > 0) {
      pool = landscape
    }
  }
  return pool
}

export const pickOpeningPhoto = (
  photos: readonly PhotoManifest[],
  preferLandscape: boolean,
  random: () => number = Math.random,
): PhotoManifest | null => {
  const pool = openingPool(photos, preferLandscape)
  if (pool.length === 0) {
    return null
  }
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]
}

/** Earliest and latest wall-clock capture times (as local ms, for formatting); undated photos are left out. */
export const summarizeSpan = (photos: readonly PhotoManifest[]) => {
  let start = Infinity
  let end = -Infinity
  for (const photo of photos) {
    const time = getCaptureTime(photo)
    if (time) {
      const ms = captureLocalMs(time)
      start = Math.min(start, ms)
      end = Math.max(end, ms)
    }
  }
  return Number.isFinite(start) ? { start, end } : null
}

interface PlacePoint {
  latitude: number
  longitude: number
  city?: string
}

/** Distinct places: a city name when geocoded, otherwise coordinates rounded to about a kilometre. */
export const countPlaces = (points: readonly PlacePoint[]) => {
  const keys = new Set<string>()
  for (const point of points) {
    keys.add(point.city ? `city:${point.city}` : `${point.latitude.toFixed(2)},${point.longitude.toFixed(2)}`)
  }
  return keys.size
}
