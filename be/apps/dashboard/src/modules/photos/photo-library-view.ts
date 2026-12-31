import type { PhotoAssetListItem } from './types'

export type PhotoSort = 'uploaded-desc' | 'uploaded-asc' | 'captured-desc' | 'captured-asc'

export const PHOTO_SORTS: readonly PhotoSort[] = ['uploaded-desc', 'uploaded-asc', 'captured-desc', 'captured-asc']

export type PhotoLibraryView = {
  attention: boolean
  tag: string | null
  camera: string | null
  sort: PhotoSort
}

function parseDate(value?: string | number | null): number {
  if (!value) {
    return 0
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0
  }
  const timestamp = Date.parse(value)
  return Number.isNaN(timestamp) ? 0 : timestamp
}

/** The date the photo was taken (manifest dateTaken, else EXIF DateTimeOriginal), 0 when unknown. */
export function getTakenAt(asset: PhotoAssetListItem): number {
  const data = asset.manifest?.data
  return parseDate(data?.dateTaken) || parseDate(data?.exif?.DateTimeOriginal)
}

/** Camera name for the Camera filter and the sheet: EXIF Model, else Make. */
export function getCameraName(asset: PhotoAssetListItem): string | null {
  const exif = asset.manifest?.data?.exif
  const name = exif?.Model?.trim() || exif?.Make?.trim()
  return name || null
}

export function getPhotoTags(asset: PhotoAssetListItem): string[] {
  const tags = asset.manifest?.data?.tags
  if (!Array.isArray(tags)) {
    return []
  }
  return tags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0).map(tag => tag.trim())
}

export function collectCameraNames(assets: readonly PhotoAssetListItem[]): string[] {
  const names = new Set<string>()
  for (const asset of assets) {
    const name = getCameraName(asset)
    if (name) {
      names.add(name)
    }
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b))
}

export function filterAndSortAssets(
  assets: readonly PhotoAssetListItem[],
  view: PhotoLibraryView,
): PhotoAssetListItem[] {
  const filtered = assets.filter((asset) => {
    if (view.attention && asset.syncStatus !== 'conflict') {
      return false
    }
    if (view.tag && !getPhotoTags(asset).includes(view.tag)) {
      return false
    }
    if (view.camera && getCameraName(asset) !== view.camera) {
      return false
    }
    return true
  })
  const byCaptured = view.sort.startsWith('captured')
  const descending = view.sort.endsWith('desc')
  return filtered.sort((a, b) => {
    const diff = byCaptured ? getTakenAt(b) - getTakenAt(a) : parseDate(b.createdAt) - parseDate(a.createdAt)
    return descending ? diff : -diff
  })
}
