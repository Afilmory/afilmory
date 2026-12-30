import type { AfilmorySearchQuery } from './manifest.service'

/** The fields a search reads from a photo, as stored in its manifest. */
export interface SearchCandidate {
  id: string
  tags: string[] | null
  dateTaken: string | null
  lastModified: string | null
  exif: {
    Make?: string | null
    Model?: string | null
    LensMake?: string | null
    LensModel?: string | null
    Rating?: number | null
    DateTimeOriginal?: string | null
  } | null
}

function toTimestamp(value: string | null | undefined): number {
  if (!value) {
    return 0
  }
  const time = Date.parse(value)
  return Number.isNaN(time) ? 0 : time
}

/**
 * Filters, orders and pages search candidates. Newest first; photos taken at the same moment are
 * ordered by id, so consecutive pages neither repeat nor skip a photo.
 */
export function selectSearchPage(
  candidates: readonly SearchCandidate[],
  query: AfilmorySearchQuery,
): { ids: string[], total: number } {
  let photos = [...candidates]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .sort((a, b) => toTimestamp(b.dateTaken) - toTimestamp(a.dateTaken))

  if (query.tags?.length) {
    const tags = query.tags
    photos
      = query.tagMode === 'intersection'
        ? photos.filter(p => tags.every(t => (p.tags ?? []).includes(t)))
        : photos.filter(p => tags.some(t => (p.tags ?? []).includes(t)))
  }
  if (query.cameras?.length) {
    const set = new Set(query.cameras)
    photos = photos.filter((p) => {
      const make = p.exif?.Make?.trim()
      const model = p.exif?.Model?.trim()
      if (!make || !model) {
        return false
      }
      return set.has(`${make} ${model}`)
    })
  }
  if (query.lenses?.length) {
    const set = new Set(query.lenses)
    photos = photos.filter((p) => {
      const model = p.exif?.LensModel?.trim()
      if (!model) {
        return false
      }
      const make = p.exif?.LensMake?.trim()
      return set.has(make ? `${make} ${model}` : model)
    })
  }
  if (query.rating !== undefined && query.rating !== null) {
    const threshold = query.rating
    photos = photos.filter(p => (p.exif?.Rating ?? 0) >= threshold)
  }
  if (query.from || query.to) {
    const fromTs = query.from ? Date.parse(`${query.from}T00:00:00.000Z`) : Number.NEGATIVE_INFINITY
    const toTs = query.to ? Date.parse(`${query.to}T23:59:59.999Z`) : Number.POSITIVE_INFINITY
    photos = photos.filter((p) => {
      for (const candidate of [p.dateTaken, p.exif?.DateTimeOriginal, p.lastModified]) {
        if (!candidate) {
          continue
        }
        const time = new Date(candidate).getTime()
        if (Number.isFinite(time)) {
          return time >= fromTs && time <= toTs
        }
      }
      return false
    })
  }

  if ((query.sort ?? 'desc') === 'asc') {
    photos.reverse()
  }

  const total = photos.length
  const offset = query.offset ?? 0
  const limit = query.limit ?? total
  return { ids: photos.slice(offset, offset + limit).map(p => p.id), total }
}
