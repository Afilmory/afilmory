import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { describe, it } from 'node:test'

import type { UploadJobState } from './upload-tray-state'
import { assessUploadFiles, deriveUploadTrayView, readQuotaReason } from './upload-tray-state'

const MB = 1024 * 1024

function job(patch: Partial<UploadJobState>): UploadJobState {
  return {
    phase: 'sending',
    sendCount: 3,
    totalBytes: 30 * MB,
    uploadedBytes: 0,
    filesUploaded: 0,
    processed: 0,
    processTotal: 0,
    inserted: [],
    skipped: [],
    failure: null,
    ...patch,
  }
}

describe('assessUploadFiles', () => {
  it('flags files the server would refuse at the plan limit; compressible photos up to 50 MB are kept', () => {
    const files = [
      { name: 'a.jpg', size: 24 * MB },
      { name: 'b.HEIC', size: 61 * MB },
      { name: 'c.jpg', size: 30 * MB },
      { name: 'd.dng', size: 30 * MB },
    ]
    assert.deepEqual(
      assessUploadFiles(files, 20).map(file => file.skipReason),
      [null, 'upload_size', null, 'upload_size'],
    )
  })

  it('keeps a Live Photo video over the limit (the server keeps the still) unless it is over the source cap', () => {
    const files = [
      { name: 'IMG_1.HEIC', size: 5 * MB },
      { name: 'IMG_1.MOV', size: 30 * MB },
      { name: 'IMG_2.MOV', size: 30 * MB },
    ]
    assert.deepEqual(
      assessUploadFiles(files, 20).map(file => file.skipReason),
      [null, null, 'upload_size'],
    )
  })

  it('flags nothing without a plan limit', () => {
    assert.deepEqual(
      assessUploadFiles([{ name: 'x.dng', size: 400 * MB }], null).map(file => file.skipReason),
      [null],
    )
  })
})

describe('deriveUploadTrayView', () => {
  it('sending counts files fully sent', () => {
    const view = deriveUploadTrayView(job({ uploadedBytes: 15 * MB, filesUploaded: 1 }))
    assert.deepEqual(view, { kind: 'sending', done: 1, total: 3, progress: 0.5 })
  })

  it('processing counts processed photos', () => {
    const view = deriveUploadTrayView(job({ phase: 'processing', processed: 2, processTotal: 4 }))
    assert.deepEqual(view, { kind: 'processing', done: 2, total: 4, progress: 0.5 })
  })

  it('done when everything went live', () => {
    const inserted = [
      { photoId: 'p1', thumbnailUrl: 't1' },
      { photoId: 'p2', thumbnailUrl: null },
    ]
    const view = deriveUploadTrayView(job({ phase: 'done', sendCount: 2, inserted }))
    assert.deepEqual(view, { kind: 'done', live: 2, inserted, skipped: [] })
  })

  it('done with skips names every skipped file and its quota reason', () => {
    const skipped = [{ name: 'b.HEIC', size: 61 * MB, reason: 'upload_size' as const }]
    const inserted = [{ photoId: 'p1', thumbnailUrl: null }]
    const view = deriveUploadTrayView(job({ phase: 'done', sendCount: 1, inserted, skipped }))
    assert.deepEqual(view, { kind: 'done-with-skips', live: 1, total: 2, inserted, skipped })
  })

  it('failed carries the message, the quota reason and the client skips', () => {
    const skipped = [{ name: 'b.HEIC', size: 61 * MB, reason: 'upload_size' as const }]
    const failure = { message: 'Managed storage is full', quotaReason: 'storage' as const }
    const view = deriveUploadTrayView(job({ phase: 'failed', failure, skipped }))
    assert.deepEqual(view, { kind: 'failed', message: 'Managed storage is full', quotaReason: 'storage', skipped })
  })
})

describe('readQuotaReason', () => {
  it('reads details.reason from a stream error payload or an HTTP error body', () => {
    assert.equal(readQuotaReason({ data: { message: 'x', code: 41, details: { reason: 'storage' } } }), 'storage')
    assert.equal(
      readQuotaReason({ response: { _data: { details: { reason: 'monthly_process' } } } }),
      'monthly_process',
    )
  })

  it('ignores anything that is not a known quota reason', () => {
    assert.equal(readQuotaReason({ data: { details: { reason: 'nope' } } }), null)
    assert.equal(readQuotaReason(new Error('boom')), null)
  })
})
