import type { PhotoManifestItem } from '@afilmory/builder'

/** "X-T5 · XF33mmF1.4" from EXIF Model (else Make) and LensModel; null without either. */
export function formatCamera(manifest: PhotoManifestItem | undefined): string | null {
  const exif = manifest?.exif
  const body = exif?.Model?.trim() || exif?.Make?.trim()
  const lens = exif?.LensModel?.trim()
  const parts = [body, lens].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

function formatShutter(value: string | number | undefined): string | null {
  if (value === undefined || value === null || value === '') {
    return null
  }
  if (typeof value === 'string') {
    return value.endsWith('s') || value.includes('/') ? value : `${value}s`
  }
  if (!Number.isFinite(value) || value <= 0) {
    return null
  }
  return value < 1 ? `1/${Math.round(1 / value)}` : `${value}s`
}

/** "f/2 · 1/250 · ISO 400" from EXIF; null when none of the three is known. */
export function formatExposure(manifest: PhotoManifestItem | undefined): string | null {
  const exif = manifest?.exif
  const aperture = exif?.FNumber ?? exif?.Aperture
  const parts = [
    typeof aperture === 'number' && Number.isFinite(aperture) ? `f/${aperture}` : null,
    formatShutter(exif?.ExposureTime ?? exif?.ShutterSpeed),
    typeof exif?.ISO === 'number' ? `ISO ${exif.ISO}` : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function basename(key: string): string {
  const index = key.lastIndexOf('/')
  return index === -1 ? key : key.slice(index + 1)
}
