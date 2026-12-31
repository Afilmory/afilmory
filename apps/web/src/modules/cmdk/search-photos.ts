import type { PhotoManifest } from '../../types/photo'

type LocationLike = { locationName?: string | null, city?: string | null, country?: string | null } | null | undefined

export const getLocationTokens = (location?: LocationLike) => {
  if (!location) {
    return []
  }

  const tokens = [location.locationName, location.city, location.country]
    .map(token => token?.trim())
    .filter((token): token is string => typeof token === 'string' && token.length > 0)

  const uniqueTokens: string[] = []
  const seen = new Set<string>()
  tokens.forEach((token) => {
    const normalized = token.toLowerCase()
    if (!seen.has(normalized)) {
      seen.add(normalized)
      uniqueTokens.push(token)
    }
  })

  return uniqueTokens
}

/** Substring match first, then an in-order subsequence match. */
export const fuzzyMatch = (text: string, query: string): boolean => {
  const lowerText = text.toLowerCase()
  const lowerQuery = query.toLowerCase()

  if (lowerText.includes(lowerQuery)) {
    return true
  }

  let queryIndex = 0
  for (let i = 0; i < lowerText.length && queryIndex < lowerQuery.length; i++) {
    if (lowerText[i] === lowerQuery[queryIndex]) {
      queryIndex++
    }
  }
  return queryIndex === lowerQuery.length
}

/** Photos whose title, description, tags, camera, lens or place contain the query. */
export const searchPhotos = (photos: readonly PhotoManifest[], query: string) => {
  const lowerQuery = query.trim().toLowerCase()
  if (!lowerQuery) {
    return []
  }

  return photos.filter((photo) => {
    const matchesTitle = photo.title?.toLowerCase().includes(lowerQuery)
    const matchesDescription = photo.description?.toLowerCase().includes(lowerQuery)
    const matchesTags = photo.tags?.some(tag => tag.toLowerCase().includes(lowerQuery))
    const matchesCamera
      = photo.exif?.Make?.toLowerCase().includes(lowerQuery) || photo.exif?.Model?.toLowerCase().includes(lowerQuery)
    const matchesLens = photo.exif?.LensModel?.toLowerCase().includes(lowerQuery)
    const locationTokens = getLocationTokens(photo.location)
    const matchesLocation = locationTokens.some(token => token.toLowerCase().includes(lowerQuery))

    return matchesTitle || matchesDescription || matchesTags || matchesCamera || matchesLens || matchesLocation
  })
}

/** The words a photo result is re-ranked against in the palette; the same fields searchPhotos reads. */
export const photoKeywords = (photo: PhotoManifest) =>
  [
    photo.title,
    photo.description,
    ...getLocationTokens(photo.location),
    ...(photo.tags || []),
    photo.exif?.Make,
    photo.exif?.Model,
    photo.exif?.LensMake,
    photo.exif?.LensModel,
  ]
    .map(value => value?.trim())
    .filter(Boolean) as string[]

export const photoSubtitle = (photo: PhotoManifest) =>
  photo.description || getLocationTokens(photo.location).join(', ') || `${photo.exif?.Model || 'Photo'}`

/** The photos the palette lists for a query, in order, capped at `limit`. */
export const searchPhotoResults = (photos: readonly PhotoManifest[], query: string, limit = 10) =>
  searchPhotos(photos, query)
    .filter((photo) => {
      const searchText = `${photo.title || photo.id} ${photoSubtitle(photo)} ${photoKeywords(photo).join(' ')}`
      return fuzzyMatch(searchText, query)
    })
    .slice(0, limit)
