import { getStorageNS } from '~/lib/ns'

import type { FileEntry, PreviewCache } from './types'

const RECENT_TAGS_STORAGE_KEY = getStorageNS('photo-upload-recent-tags')
const RECENT_TAGS_LIMIT = 8

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'bmp',
  'tiff',
  'tif',
  'heic',
  'heif',
  'hif',
  'avif',
  'raw',
  'dng',
])

const isMovFile = (name: string) => name.toLowerCase().endsWith('.mov')

const getFileExtension = (name: string) => {
  const normalized = name.toLowerCase()
  const lastDotIndex = normalized.lastIndexOf('.')
  return lastDotIndex === -1 ? '' : normalized.slice(lastDotIndex + 1)
}

const getBaseName = (name: string) => {
  const normalized = name.toLowerCase()
  const lastDotIndex = normalized.lastIndexOf('.')
  return lastDotIndex === -1 ? normalized : normalized.slice(0, lastDotIndex)
}

export function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '—'
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const size = bytes / 1024 ** exponent
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[exponent]}`
}

const PREVIEW_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/bmp',
  'image/avif',
])

const PREVIEW_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif'])

const PREVIEW_SIZE_LIMIT_BYTES = 50 * 1024 * 1024

export function entryFingerprint(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`
}

export function shouldGeneratePreview(file: File): boolean {
  if (file.size > PREVIEW_SIZE_LIMIT_BYTES) {
    return false
  }
  const mime = file.type?.toLowerCase() ?? ''
  if (mime) {
    return PREVIEW_MIME_TYPES.has(mime)
  }
  return PREVIEW_EXTENSIONS.has(getFileExtension(file.name))
}

export function revokePreviewUrls(cache: PreviewCache, fingerprintsToRevoke?: string[]): void {
  if (fingerprintsToRevoke === undefined) {
    cache.forEach((url) => {
      if (url !== null) {
        URL.revokeObjectURL(url)
      }
    })
    cache.clear()
    return
  }

  for (const fp of fingerprintsToRevoke) {
    const url = cache.get(fp)
    if (url) {
      URL.revokeObjectURL(url)
    }
    cache.delete(fp)
  }
}

export function primePreviewCache(files: File[], cache: PreviewCache): void {
  for (const file of files) {
    const fp = entryFingerprint(file)
    if (cache.has(fp)) {
      continue
    }
    cache.set(fp, shouldGeneratePreview(file) ? URL.createObjectURL(file) : null)
  }
}

export function createFileEntries(files: File[], cache: PreviewCache): FileEntry[] {
  return files.map((file, index) => {
    const id = entryFingerprint(file)
    return { index, id, name: file.name, size: file.size, previewUrl: cache.get(id) ?? null }
  })
}

export function sanitizeTagSegment(tag: string): string {
  if (typeof tag !== 'string') {
    return ''
  }
  const normalized = tag
    .normalize('NFKC')
    .trim()
    .replaceAll(/[\\/]+/g, '-')
    .replaceAll(/\s+/g, '-')
    .replaceAll(/[^\w\u00A0-\uFFFF.-]/g, '-')
    .replaceAll(/-+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
  return normalized
}

export function deriveDirectoryFromTags(tags: string[]): string | null {
  if (!Array.isArray(tags) || tags.length === 0) {
    return null
  }
  const segments = tags.map(element => sanitizeTagSegment(element)).filter(segment => segment.length > 0)

  if (segments.length === 0) {
    return null
  }

  return segments.join('/')
}

export function collectUnmatchedMovFiles(files: File[]) {
  const imageBaseNames = new Set(
    files.filter(file => IMAGE_EXTENSIONS.has(getFileExtension(file.name))).map(file => getBaseName(file.name)),
  )

  const unmatched = files.filter(file => isMovFile(file.name) && !imageBaseNames.has(getBaseName(file.name)))

  return {
    unmatched,
    hasMov: files.some(file => isMovFile(file.name)),
  }
}

export function calculateTotalSize(files: File[]): number {
  return files.reduce((sum, file) => sum + file.size, 0)
}

export function readRecentTags(): string[] {
  if (typeof localStorage === 'undefined') {
    return []
  }
  try {
    const raw = localStorage.getItem(RECENT_TAGS_STORAGE_KEY)
    if (!raw) {
      return []
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    const seen = new Set<string>()
    const result: string[] = []
    for (const item of parsed) {
      if (typeof item !== 'string') {
        continue
      }
      const normalized = item.trim().toLowerCase()
      if (!normalized || seen.has(normalized)) {
        continue
      }
      seen.add(normalized)
      result.push(normalized)
      if (result.length >= RECENT_TAGS_LIMIT) {
        break
      }
    }
    return result
  }
  catch {
    return []
  }
}

export function rememberRecentTags(tags: string[]): void {
  if (typeof localStorage === 'undefined' || !Array.isArray(tags) || tags.length === 0) {
    return
  }
  const incoming: string[] = []
  const seen = new Set<string>()
  for (const tag of tags) {
    if (typeof tag !== 'string') {
      continue
    }
    const normalized = tag.trim().toLowerCase()
    if (!normalized || seen.has(normalized)) {
      continue
    }
    seen.add(normalized)
    incoming.push(normalized)
  }
  if (incoming.length === 0) {
    return
  }
  const existing = readRecentTags().filter(tag => !seen.has(tag))
  const next = [...incoming, ...existing].slice(0, RECENT_TAGS_LIMIT)
  try {
    localStorage.setItem(RECENT_TAGS_STORAGE_KEY, JSON.stringify(next))
  }
  catch {
    // ignore quota errors
  }
}
