import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { selectNeedsYouSources } from './needs-you-sources'

it('reads billing only for the workspace owner (the billing API is owner-only)', () => {
  assert.deepEqual(selectNeedsYouSources('owner'), {
    conflicts: true,
    billing: true,
    domains: true,
    reports: true,
    comments: true,
  })
})

it('skips billing for an admin so Home shows no permanent error', () => {
  assert.deepEqual(selectNeedsYouSources('admin'), {
    conflicts: true,
    billing: false,
    domains: true,
    reports: true,
    comments: true,
  })
})

it('skips billing while the role is unknown', () => {
  assert.equal(selectNeedsYouSources(null).billing, false)
  assert.equal(selectNeedsYouSources(undefined).billing, false)
})
