import { photoLoader } from '@afilmory/data'

import { convertPhotosToMarkersFromEXIF } from '~/lib/map-utils'

let cached: boolean | null = null

/** Whether any photo in the gallery carries GPS coordinates. The manifest is static, so this is computed once. */
export const galleryHasLocations = () => {
  cached ??= convertPhotosToMarkersFromEXIF(photoLoader.getPhotos()).length > 0
  return cached
}
