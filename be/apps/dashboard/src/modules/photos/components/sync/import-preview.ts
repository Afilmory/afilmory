import type { PhotoSyncResult, PhotoSyncRunRecord } from '../../types'

export type ImportPreview = {
  /** Files in storage with no photo yet (to import + skipped for a plan limit). */
  newCount: number
  importCount: number
  /** Published photos whose file changed in storage (metadata mismatch or another file with the same id). */
  changedCount: number
  /** Published photos whose file is gone from storage. */
  missingCount: number
  skippedTotal: number
  skippedByReason: Record<string, number>
  /** Nothing to import, flag or update. */
  upToDate: boolean
}

/** Copy counts for the import sheet's Preview card, from a dry run. */
export function summarizeImportPreview(result: Pick<PhotoSyncResult, 'summary' | 'actions'>): ImportPreview {
  let importCount = 0
  let changedCount = 0
  let missingCount = 0
  let updateCount = 0
  const skippedByReason: Record<string, number> = {}

  for (const action of result.actions) {
    if (action.quotaReason) {
      skippedByReason[action.quotaReason] = (skippedByReason[action.quotaReason] ?? 0) + 1
      continue
    }
    switch (action.type) {
      case 'insert': {
        importCount += 1
        break
      }
      case 'update': {
        updateCount += 1
        break
      }
      case 'conflict': {
        if (action.conflictPayload?.type === 'missing-in-storage') {
          missingCount += 1
        }
        else if (action.conflictPayload) {
          changedCount += 1
        }
        break
      }
    }
  }

  const skippedTotal = Object.values(skippedByReason).reduce((sum, count) => sum + count, 0)
  return {
    newCount: importCount + skippedTotal,
    importCount,
    changedCount,
    missingCount,
    skippedTotal,
    skippedByReason,
    upToDate: importCount + changedCount + missingCount + updateCount + result.summary.updated === 0,
  }
}

export type ImportRunPart = 'added' | 'updated' | 'removed' | 'skipped' | 'attention' | 'failed'

/**
 * One history row of GET /data-sync/runs: the counts that happened, toned by what needs the owner. A run with
 * errors still finished, so it reads "Done with errors" in orange rather than a plain "Done".
 */
export function summarizeImportRun(run: PhotoSyncRunRecord): {
  parts: Array<[ImportRunPart, number]>
  tone: 'ok' | 'warn'
  status: 'done' | 'done-with-errors'
} {
  const { inserted, updated, deleted, skipped, conflicts, errors } = run.summary
  const parts = (
    [
      ['added', inserted],
      ['updated', updated],
      ['removed', deleted],
      ['skipped', skipped],
      ['attention', conflicts],
      ['failed', errors],
    ] as Array<[ImportRunPart, number]>
  ).filter(([, count]) => count > 0)
  return {
    parts,
    tone: errors > 0 || conflicts > 0 ? 'warn' : 'ok',
    status: errors > 0 ? 'done-with-errors' : 'done',
  }
}
