import type { PhotoManifest } from '../../../types/photo'
import { cameraName } from './facets'

/** Camera filter value (make + model) → the model alone, which is how cameras are shown. */
export const cameraModelLabels = (photos: readonly PhotoManifest[]) => {
  const labels = new Map<string, string>()
  for (const photo of photos) {
    const name = cameraName(photo)
    const model = photo.exif?.Model?.trim()
    if (name && model) {
      labels.set(name, model)
    }
  }
  return labels
}

export const cameraLabel = (labels: ReadonlyMap<string, string>, camera: string) => labels.get(camera) ?? camera
