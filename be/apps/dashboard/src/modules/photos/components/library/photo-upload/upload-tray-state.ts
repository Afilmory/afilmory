/** Quota reasons core attaches to a refused upload or import (billing-quota.error.ts). */
export type UploadQuotaReason = 'upload_size' | 'monthly_process' | 'library_items' | 'storage' | 'sync_object_size'

const QUOTA_REASONS = new Set<string>([
  'upload_size',
  'monthly_process',
  'library_items',
  'storage',
  'sync_object_size',
])

export type SkippedUploadFile = { name: string, size: number, reason: UploadQuotaReason }
export type InsertedPhoto = { photoId: string, thumbnailUrl: string | null }

/** What the tray knows about one upload, written by the upload runner. */
export type UploadJobState = {
  phase: 'sending' | 'processing' | 'done' | 'failed'
  /** Files sent to the server (client skips excluded). */
  sendCount: number
  totalBytes: number
  uploadedBytes: number
  filesUploaded: number
  processed: number
  processTotal: number
  inserted: InsertedPhoto[]
  /** Files left out before sending, each with the limit that stopped it. */
  skipped: SkippedUploadFile[]
  failure: { message: string, quotaReason: UploadQuotaReason | null } | null
}

export type UploadTrayView
  = | { kind: 'sending', done: number, total: number, progress: number }
    | { kind: 'processing', done: number, total: number, progress: number }
    | { kind: 'done', live: number, inserted: InsertedPhoto[], skipped: SkippedUploadFile[] }
    | { kind: 'done-with-skips', live: number, total: number, inserted: InsertedPhoto[], skipped: SkippedUploadFile[] }
    | { kind: 'failed', message: string, quotaReason: UploadQuotaReason | null, skipped: SkippedUploadFile[] }

const ratio = (done: number, total: number) => (total > 0 ? Math.min(1, done / total) : 0)

export function deriveUploadTrayView(job: UploadJobState): UploadTrayView {
  switch (job.phase) {
    case 'sending': {
      return {
        kind: 'sending',
        done: job.filesUploaded,
        total: job.sendCount,
        progress: ratio(job.uploadedBytes, job.totalBytes),
      }
    }
    case 'processing': {
      return {
        kind: 'processing',
        done: job.processed,
        total: job.processTotal,
        progress: ratio(job.processed, job.processTotal),
      }
    }
    case 'done': {
      if (job.skipped.length > 0) {
        return {
          kind: 'done-with-skips',
          live: job.inserted.length,
          total: job.inserted.length + job.skipped.length,
          inserted: job.inserted,
          skipped: job.skipped,
        }
      }
      return { kind: 'done', live: job.inserted.length, inserted: job.inserted, skipped: [] }
    }
    case 'failed': {
      return {
        kind: 'failed',
        message: job.failure?.message ?? '',
        quotaReason: job.failure?.quotaReason ?? null,
        skipped: job.skipped,
      }
    }
  }
}

const MB = 1024 * 1024
/** Core recompresses photos over the plan limit when the source is at most this big (photo-upload-limits.ts). */
const COMPRESSIBLE_SOURCE_LIMIT_BYTES = 50 * MB
const COMPRESSIBLE_EXTENSIONS = new Set([
  'heic',
  'heif',
  'hif',
  'jpg',
  'jpeg',
  'jfif',
  'pjpeg',
  'pjp',
  'avif',
  'png',
  'tif',
  'tiff',
  'webp',
])
const VIDEO_EXTENSIONS = new Set(['mov', 'mp4', 'qt'])

const extensionOf = (name: string) => {
  const index = name.lastIndexOf('.')
  return index === -1 ? '' : name.slice(index + 1).toLowerCase()
}
const stemOf = (name: string) => {
  const index = name.lastIndexOf('.')
  return (index === -1 ? name : name.slice(0, index)).toLowerCase()
}

/**
 * Which picked files core would refuse for the plan's per-file size (maxUploadSizeMb), so they are left
 * out before sending instead of failing the whole upload: anything over the recompression source cap, and
 * files over the limit core cannot shrink. Photos it can shrink and Live Photo videos it can drop are kept.
 */
export function assessUploadFiles<T extends { name: string, size: number }>(
  files: readonly T[],
  maxUploadSizeMb: number | null,
): Array<T & { skipReason: 'upload_size' | null }> {
  if (maxUploadSizeMb === null) {
    return files.map(file => ({ ...file, skipReason: null }))
  }
  const limit = maxUploadSizeMb * MB
  const sourceLimit = Math.max(limit, COMPRESSIBLE_SOURCE_LIMIT_BYTES)
  const photoStems = new Set(
    files.filter(file => COMPRESSIBLE_EXTENSIONS.has(extensionOf(file.name))).map(file => stemOf(file.name)),
  )

  return files.map((file) => {
    const extension = extensionOf(file.name)
    const shrinkable
      = COMPRESSIBLE_EXTENSIONS.has(extension) || (VIDEO_EXTENSIONS.has(extension) && photoStems.has(stemOf(file.name)))
    const refused = file.size > sourceLimit || (file.size > limit && !shrinkable)
    return { ...file, skipReason: refused ? 'upload_size' : null }
  })
}

/** The quota reason in a refused request: details.reason of a stream error payload or an HTTP error body. */
export function readQuotaReason(error: unknown): UploadQuotaReason | null {
  if (!error || typeof error !== 'object') {
    return null
  }
  const source = error as { data?: unknown, response?: { _data?: unknown } }
  for (const payload of [source.data, source.response?._data]) {
    const reason = (payload as { details?: { reason?: unknown } } | null | undefined)?.details?.reason
    if (typeof reason === 'string' && QUOTA_REASONS.has(reason)) {
      return reason as UploadQuotaReason
    }
  }
  return null
}
