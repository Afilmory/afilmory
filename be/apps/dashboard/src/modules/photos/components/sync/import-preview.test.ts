import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { describe, it } from 'node:test'

import type { PhotoSyncAction, PhotoSyncResultSummary, PhotoSyncRunRecord } from '../../types'
import { summarizeImportPreview, summarizeImportRun } from './import-preview'

function action(patch: Partial<PhotoSyncAction>): PhotoSyncAction {
  return { type: 'noop', storageKey: 'k', photoId: null, applied: false, ...patch }
}

const summary = (patch: Partial<PhotoSyncResultSummary>): PhotoSyncResultSummary => ({
  storageObjects: 0,
  databaseRecords: 0,
  inserted: 0,
  updated: 0,
  deleted: 0,
  conflicts: 0,
  skipped: 0,
  errors: 0,
  ...patch,
})

describe('summarizeImportPreview', () => {
  it('counts new (imported + skipped for a limit), changed and missing from the dry run actions', () => {
    const actions = [
      action({ type: 'insert' }),
      action({ type: 'insert' }),
      action({ type: 'noop', quotaReason: 'library_items' }),
      action({ type: 'noop', quotaReason: 'sync_object_size' }),
      action({ type: 'noop', quotaReason: 'library_items' }),
      action({ type: 'conflict', conflictPayload: { type: 'metadata-mismatch' } }),
      action({ type: 'conflict', conflictPayload: { type: 'photo-id-conflict' } }),
      action({ type: 'conflict', conflictPayload: { type: 'missing-in-storage' } }),
      action({ type: 'update' }),
    ]
    assert.deepEqual(summarizeImportPreview({ summary: summary({}), actions }), {
      newCount: 5,
      importCount: 2,
      changedCount: 2,
      missingCount: 1,
      skippedTotal: 3,
      skippedByReason: { library_items: 2, sync_object_size: 1 },
      upToDate: false,
    })
  })

  it('is up to date when the dry run found nothing to do', () => {
    const preview = summarizeImportPreview({ summary: summary({}), actions: [action({ type: 'noop' })] })
    assert.equal(preview.upToDate, true)
    assert.equal(preview.newCount, 0)
  })

  it('status-only updates still need a run', () => {
    const preview = summarizeImportPreview({ summary: summary({ updated: 1 }), actions: [action({ type: 'update' })] })
    assert.equal(preview.upToDate, false)
  })
})

describe('summarizeImportRun', () => {
  const run = (patch: Partial<PhotoSyncResultSummary>): PhotoSyncRunRecord => ({
    id: 'r',
    dryRun: false,
    summary: summary(patch),
    actionsCount: 0,
    startedAt: '2026-12-27T10:00:00.000Z',
    completedAt: '2026-12-27T10:01:00.000Z',
  })

  it('lists only the counts that happened, attention when photos need it', () => {
    assert.deepEqual(summarizeImportRun(run({ inserted: 40, skipped: 3 })), {
      parts: [
        ['added', 40],
        ['skipped', 3],
      ],
      tone: 'ok',
      status: 'done',
    })
    assert.deepEqual(summarizeImportRun(run({ inserted: 2, conflicts: 1 })), {
      parts: [
        ['added', 2],
        ['attention', 1],
      ],
      tone: 'warn',
      status: 'done',
    })
  })

  it('errors read as done with errors (orange); nothing at all reads as no changes', () => {
    assert.deepEqual(summarizeImportRun(run({ updated: 1, deleted: 2, errors: 1 })), {
      parts: [
        ['updated', 1],
        ['removed', 2],
        ['failed', 1],
      ],
      tone: 'warn',
      status: 'done-with-errors',
    })
    assert.deepEqual(summarizeImportRun(run({})), { parts: [], tone: 'ok', status: 'done' })
  })
})
