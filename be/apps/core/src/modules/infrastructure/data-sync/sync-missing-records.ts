import type { StorageConfig, StorageManager } from '@afilmory/builder'
import type { photoAssets } from '@afilmory/db'
import { DATABASE_ONLY_PROVIDER } from '@afilmory/db'

type PhotoAssetRecord = typeof photoAssets.$inferSelect

interface ListingLimits {
  maxFileLimit?: number | null
  excludeRegex?: string | null
}

export interface MissingRecordsResult {
  missing: PhotoAssetRecord[]
  /** Why records were not checked at all, for the sync log. */
  skippedReason: string | null
}

/**
 * Records whose file is really gone from the storage being synced. Absence from a listing is only a
 * hint: a record counts as missing when it lives in the listed storage, the listing could have
 * contained it (not capped by `maxFileLimit`, not hidden by `excludeRegex`) and a direct check
 * of its key confirms the object does not exist. A wrong verdict here deletes real photos.
 */
export async function findRecordsMissingInStorage(params: {
  records: readonly PhotoAssetRecord[]
  listedKeys: ReadonlySet<string>
  storageConfig: StorageConfig
  storageManager: Pick<StorageManager, 'exists'>
}): Promise<MissingRecordsResult> {
  const { storageConfig } = params
  const candidates = params.records.filter(
    record =>
      record.storageProvider !== DATABASE_ONLY_PROVIDER
      && record.storageProvider === storageConfig.provider
      && !params.listedKeys.has(record.storageKey),
  )
  if (candidates.length === 0) {
    return { missing: [], skippedReason: null }
  }

  const limits = storageConfig as ListingLimits
  if (typeof limits.maxFileLimit === 'number' && limits.maxFileLimit > 0) {
    return {
      missing: [],
      skippedReason: `存储列表受 maxFileLimit=${limits.maxFileLimit} 限制，未列出的记录不会被视为缺失。`,
    }
  }

  const excludePattern = limits.excludeRegex ? safeRegExp(limits.excludeRegex) : null
  const missing: PhotoAssetRecord[] = []
  for (const record of candidates) {
    if (excludePattern?.test(record.storageKey)) {
      continue
    }
    // A failing check throws: an outage must never read as "missing".
    if (!(await params.storageManager.exists(record.storageKey))) {
      missing.push(record)
    }
  }
  return { missing, skippedReason: null }
}

function safeRegExp(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern)
  }
  catch {
    return null
  }
}
