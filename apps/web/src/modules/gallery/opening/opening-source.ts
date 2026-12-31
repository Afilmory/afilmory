import type { PhotoManifest } from '~/types/photo'

const WEB_FORMATS = /^(?:jpe?g|png|webp|avif)$/i

/** Largest original the opening frame will download over the thumbnail, in bytes. */
export const OPENING_ORIGINAL_BUDGET = {
  desktop: 16_000_000,
  mobile: 4_000_000,
} as const

/** The original to swap in once the thumbnail is showing, or null to stay on the thumbnail. */
export const openingOriginalUrl = (photo: PhotoManifest, budget: number) =>
  WEB_FORMATS.test(photo.format) && photo.size > 0 && photo.size <= budget ? photo.originalUrl : null

/** Among equally good candidates, prefer ones whose original can be shown full resolution. */
export const preferSharpOpening = (pool: readonly PhotoManifest[], budget: number) => {
  const sharp = pool.filter(photo => openingOriginalUrl(photo, budget) !== null)
  return sharp.length > 0 ? sharp : [...pool]
}
