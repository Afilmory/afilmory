import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { describe, it } from 'node:test'

import { derivePhotoBadge, getConflictActions, getDeleteStorageChoice, isPhotoNeedingAttention } from './photo-status'

describe('derivePhotoBadge', () => {
  it('names a conflict by its type, never the raw status', () => {
    assert.equal(
      derivePhotoBadge({ syncStatus: 'conflict', conflictType: 'missing-in-storage', isNew: false }),
      'missing',
    )
    assert.equal(
      derivePhotoBadge({ syncStatus: 'conflict', conflictType: 'metadata-mismatch', isNew: false }),
      'changed',
    )
    assert.equal(
      derivePhotoBadge({ syncStatus: 'conflict', conflictType: 'photo-id-conflict', isNew: false }),
      'changed',
    )
  })

  it('keeps a conflict whose payload is not known yet visible', () => {
    assert.equal(derivePhotoBadge({ syncStatus: 'conflict', conflictType: null, isNew: false }), 'attention')
  })

  it('a conflict outranks the session New badge', () => {
    assert.equal(
      derivePhotoBadge({ syncStatus: 'conflict', conflictType: 'missing-in-storage', isNew: true }),
      'missing',
    )
  })

  it('live photos are silent unless new this session; pending never shows', () => {
    assert.equal(derivePhotoBadge({ syncStatus: 'synced', conflictType: null, isNew: false }), null)
    assert.equal(derivePhotoBadge({ syncStatus: 'pending', conflictType: null, isNew: false }), null)
    assert.equal(derivePhotoBadge({ syncStatus: 'synced', conflictType: null, isNew: true }), 'new')
  })

  it('only conflicts need attention', () => {
    assert.equal(isPhotoNeedingAttention({ syncStatus: 'conflict' }), true)
    assert.equal(isPhotoNeedingAttention({ syncStatus: 'synced' }), false)
    assert.equal(isPhotoNeedingAttention({ syncStatus: 'pending' }), false)
  })
})

describe('getConflictActions', () => {
  const pick = (type: Parameters<typeof getConflictActions>[0]) =>
    getConflictActions(type).map(action => [action.id, action.strategy, action.emphasis, action.confirm])

  it('file missing: keep showing keeps the record, removing it follows storage after a confirm', () => {
    assert.deepEqual(pick('missing-in-storage'), [
      ['keep-showing', 'prefer-database', 'primary', false],
      ['remove-from-gallery', 'prefer-storage', 'danger', true],
    ])
  })

  it('changed in storage: the new file comes from storage, the published version from the database', () => {
    assert.deepEqual(pick('metadata-mismatch'), [
      ['use-new-file', 'prefer-storage', 'primary', false],
      ['keep-published', 'prefer-database', 'secondary', false],
    ])
  })

  it('photo id conflict: same two outcomes, worded with both keys', () => {
    assert.deepEqual(pick('photo-id-conflict'), [
      ['use-incoming-file', 'prefer-storage', 'primary', false],
      ['keep-current-file', 'prefer-database', 'secondary', false],
    ])
  })

  it('offers nothing for an unknown conflict', () => {
    assert.deepEqual(getConflictActions(null), [])
  })
})

describe('getDeleteStorageChoice', () => {
  it('own storage: the option shows and starts checked', () => {
    assert.deepEqual(getDeleteStorageChoice(['s3']), { kind: 'own', defaultDeleteFromStorage: true })
    assert.deepEqual(getDeleteStorageChoice(['managed', 'github']), { kind: 'own', defaultDeleteFromStorage: true })
  })

  it('managed storage: files always go with the photo, no option', () => {
    assert.deepEqual(getDeleteStorageChoice(['managed', 'managed']), {
      kind: 'managed',
      defaultDeleteFromStorage: false,
    })
  })

  it('database-only records have no original left', () => {
    assert.deepEqual(getDeleteStorageChoice(['database-only']), { kind: 'none', defaultDeleteFromStorage: false })
    assert.deepEqual(getDeleteStorageChoice([]), { kind: 'none', defaultDeleteFromStorage: false })
  })
})
