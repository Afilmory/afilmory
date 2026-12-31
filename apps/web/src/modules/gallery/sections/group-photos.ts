import type { PhotoManifest } from '~/types/photo'

import type { CaptureTime } from '../capture-time'
import { getCaptureTime } from '../capture-time'

export type GalleryScale = 'day' | 'month' | 'year'

export interface PhotoSection {
  /** `YYYY-MM-DD`, `YYYY-MM`, `YYYY`, or `undated` */
  key: string
  scale: GalleryScale
  /** The section's first wall-clock day as a local midnight (for formatting); null for undated photos */
  start: number | null
  count: number
  /** Most common camera model in the section */
  camera: string | null
  /** Number of distinct camera models */
  cameraCount: number
  /** Most common place name in the section */
  place: string | null
  photos: PhotoManifest[]
}

export const UNDATED_SECTION_KEY = 'undated'

const pad = (n: number) => String(n).padStart(2, '0')

const keyFor = (time: CaptureTime, scale: GalleryScale): { key: string, start: number } => {
  const y = time.year
  const m = time.month - 1
  if (scale === 'year') {
    return { key: String(y), start: new Date(y, 0, 1).getTime() }
  }
  if (scale === 'month') {
    return { key: `${y}-${pad(m + 1)}`, start: new Date(y, m, 1).getTime() }
  }
  const d = time.day
  return { key: `${y}-${pad(m + 1)}-${pad(d)}`, start: new Date(y, m, d).getTime() }
}

const mostCommon = (values: (string | null | undefined)[]) => {
  const counts = new Map<string, number>()
  for (const value of values) {
    const v = value?.trim()
    if (v) {
      counts.set(v, (counts.get(v) ?? 0) + 1)
    }
  }
  let best: string | null = null
  let bestCount = 0
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value
      bestCount = count
    }
  }
  return { value: best, distinct: counts.size }
}

/**
 * Split photos (already in display order) into calendar sections by each photo's own wall-clock
 * capture date (exif.DateTimeOriginal, offset ignored), so a section matches the date its photos show.
 * Sections keep the order in which they first appear; photos without a capture time go last.
 */
export const groupPhotosByScale = (photos: readonly PhotoManifest[], scale: GalleryScale): PhotoSection[] => {
  const buckets = new Map<string, { start: number | null, photos: PhotoManifest[] }>()
  const undated: PhotoManifest[] = []

  for (const photo of photos) {
    const time = getCaptureTime(photo)
    if (!time) {
      undated.push(photo)
      continue
    }
    const { key, start } = keyFor(time, scale)
    const bucket = buckets.get(key)
    if (bucket) {
      bucket.photos.push(photo)
    }
    else {
      buckets.set(key, { start, photos: [photo] })
    }
  }

  const toSection = (key: string, start: number | null, list: PhotoManifest[]): PhotoSection => {
    const camera = mostCommon(list.map(p => p.exif?.Model))
    const place = mostCommon(list.map(p => p.location?.city ?? p.location?.locationName))
    return {
      key,
      scale,
      start,
      count: list.length,
      camera: camera.value,
      cameraCount: camera.distinct,
      place: place.value,
      photos: list,
    }
  }

  const sections = Array.from(buckets, ([key, bucket]) => toSection(key, bucket.start, bucket.photos))
  if (undated.length > 0) {
    sections.push(toSection(UNDATED_SECTION_KEY, null, undated))
  }
  return sections
}
