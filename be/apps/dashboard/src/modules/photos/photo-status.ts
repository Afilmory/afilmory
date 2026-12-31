import type { PhotoAssetListItem, PhotoSyncConflictType } from './types'

/** Card / sheet badge in the owner's words: File missing, Changed in storage, New (this session). Live is silent. */
export type PhotoBadge = 'missing' | 'changed' | 'attention' | 'new'

export function isPhotoNeedingAttention(asset: Pick<PhotoAssetListItem, 'syncStatus'>): boolean {
  return asset.syncStatus === 'conflict'
}

/**
 * A conflict names its type (missing-in-storage → File missing; metadata-mismatch and photo-id-conflict →
 * Changed in storage); a conflict whose payload has not loaded is still flagged. "pending" has no writer, so it never shows.
 */
export function derivePhotoBadge(input: {
  syncStatus: PhotoAssetListItem['syncStatus']
  conflictType: PhotoSyncConflictType | null | undefined
  isNew: boolean
}): PhotoBadge | null {
  if (input.syncStatus === 'conflict') {
    switch (input.conflictType) {
      case 'missing-in-storage': {
        return 'missing'
      }
      case 'metadata-mismatch':
      case 'photo-id-conflict': {
        return 'changed'
      }
      default: {
        return 'attention'
      }
    }
  }
  return input.isNew ? 'new' : null
}

export type ConflictActionId
  = 'keep-showing' | 'remove-from-gallery' | 'use-new-file' | 'keep-published' | 'use-incoming-file' | 'keep-current-file'

export type ConflictAction = {
  id: ConflictActionId
  /** Resolve strategy sent to POST /data-sync/conflicts/:id/resolve. */
  strategy: 'prefer-database' | 'prefer-storage'
  emphasis: 'primary' | 'secondary' | 'danger'
  /** Ask before running (it removes the photo from the gallery). */
  confirm: boolean
}

/**
 * Conflict choices worded as gallery outcomes (spec D9), mapped to what core does per type:
 * - missing-in-storage: prefer-database keeps the record as database-only (still shown); prefer-storage
 *   re-checks the file and deletes the record when it is gone.
 * - metadata-mismatch: prefer-storage reprocesses the file in storage; prefer-database keeps the published
 *   manifest and accepts the new file's metadata hash.
 * - photo-id-conflict: prefer-storage points the photo at the incoming key and reprocesses it; prefer-database
 *   keeps the current record.
 */
export function getConflictActions(type: PhotoSyncConflictType | null | undefined): ConflictAction[] {
  switch (type) {
    case 'missing-in-storage': {
      return [
        { id: 'keep-showing', strategy: 'prefer-database', emphasis: 'primary', confirm: false },
        { id: 'remove-from-gallery', strategy: 'prefer-storage', emphasis: 'danger', confirm: true },
      ]
    }
    case 'metadata-mismatch': {
      return [
        { id: 'use-new-file', strategy: 'prefer-storage', emphasis: 'primary', confirm: false },
        { id: 'keep-published', strategy: 'prefer-database', emphasis: 'secondary', confirm: false },
      ]
    }
    case 'photo-id-conflict': {
      return [
        { id: 'use-incoming-file', strategy: 'prefer-storage', emphasis: 'primary', confirm: false },
        { id: 'keep-current-file', strategy: 'prefer-database', emphasis: 'secondary', confirm: false },
      ]
    }
    default: {
      return []
    }
  }
}

/** Conflict types whose two outcomes read the same for any number of photos (duplicates name each file, so no bulk). */
const BULK_CONFLICT_TYPES: ReadonlySet<PhotoSyncConflictType> = new Set(['missing-in-storage', 'metadata-mismatch'])

/**
 * Selection-bar outcomes for the selected photos: offered only when every one has the same bulk-able conflict
 * type; a mixed selection (or one with a photo that is not in conflict) offers none.
 */
export function getBulkConflictActions(
  types: ReadonlyArray<PhotoSyncConflictType | null | undefined>,
): ConflictAction[] {
  const [first] = types
  if (!first || !BULK_CONFLICT_TYPES.has(first) || types.some(type => type !== first)) {
    return []
  }
  return getConflictActions(first)
}

const MANAGED_PROVIDER = 'managed'
const DATABASE_ONLY_PROVIDER = 'database-only'

export type DeleteStorageChoice = {
  /** own: the workspace's storage keeps the file unless asked; managed: files always go; none: no original left. */
  kind: 'own' | 'managed' | 'none'
  defaultDeleteFromStorage: boolean
}

/** What the delete prompt offers for the photos' storage (spec D10): own storage shows the option, checked. */
export function getDeleteStorageChoice(storageProviders: readonly string[]): DeleteStorageChoice {
  if (storageProviders.some(provider => provider !== MANAGED_PROVIDER && provider !== DATABASE_ONLY_PROVIDER)) {
    return { kind: 'own', defaultDeleteFromStorage: true }
  }
  if (storageProviders.includes(MANAGED_PROVIDER)) {
    return { kind: 'managed', defaultDeleteFromStorage: false }
  }
  return { kind: 'none', defaultDeleteFromStorage: false }
}
