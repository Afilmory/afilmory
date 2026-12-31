import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { photoTasksLeaveReason } from './photo-tasks-leave'

it('asks before leaving while photos are sending or processing', () => {
  assert.equal(photoTasksLeaveReason({ uploadPhase: 'sending', importPhase: undefined }), 'upload')
  assert.equal(photoTasksLeaveReason({ uploadPhase: 'processing', importPhase: 'done' }), 'upload')
})

it('asks while an import runs and no upload does', () => {
  assert.equal(photoTasksLeaveReason({ uploadPhase: 'done', importPhase: 'running' }), 'import')
})

it('lets you go once the tasks have finished or failed', () => {
  assert.equal(photoTasksLeaveReason({ uploadPhase: 'done', importPhase: 'failed' }), null)
  assert.equal(photoTasksLeaveReason({ uploadPhase: 'failed', importPhase: undefined }), null)
  assert.equal(photoTasksLeaveReason({ uploadPhase: undefined, importPhase: undefined }), null)
})
