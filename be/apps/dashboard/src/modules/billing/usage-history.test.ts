import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import type { BillingUsageEvent } from './types'
import { describeUsageEvent } from './usage-history'

function event(overrides: Partial<BillingUsageEvent>): BillingUsageEvent {
  return {
    id: 'e1',
    eventType: 'photo.asset.created',
    quantity: 1,
    unit: 'count',
    metadata: null,
    occurredAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  }
}

it('uploads read as photos uploaded, counted from the metadata', () => {
  assert.deepEqual(
    describeUsageEvent(event({ quantity: 12, metadata: { count: 12, uploadSource: 'manual-upload' } })),
    {
      key: 'plan.history.uploaded',
      values: { count: 12 },
    },
  )
})

it('photos an import added are told by the import row, not twice', () => {
  assert.equal(describeUsageEvent(event({ quantity: 40, metadata: { count: 40, uploadSource: 'data-sync' } })), null)
})

it('deletions read as photos deleted, as a positive count', () => {
  assert.deepEqual(
    describeUsageEvent(event({ eventType: 'photo.asset.deleted', quantity: -2, metadata: { count: 2 } })),
    {
      key: 'plan.history.deleted',
      values: { count: 2 },
    },
  )
  assert.deepEqual(describeUsageEvent(event({ eventType: 'photo.asset.deleted', quantity: -3, metadata: null })), {
    key: 'plan.history.deleted',
    values: { count: 3 },
  })
})

it('an import lists what it added, changed, removed and skipped, leaving out zeros', () => {
  const described = describeUsageEvent(
    event({
      eventType: 'data.sync.completed',
      quantity: 1,
      metadata: { summary: { inserted: 40, updated: 0, deleted: 1, skipped: 3, conflicts: 0, errors: 0 } },
    }),
  )
  assert.deepEqual(described, {
    key: 'plan.history.import-summary',
    values: { count: 40 },
    parts: [
      { key: 'plan.history.import-part.removed', values: { count: 1 } },
      { key: 'plan.history.import-part.skipped', values: { count: 3 } },
    ],
  })
})

it('an import without a summary still shows as an import that added nothing', () => {
  assert.deepEqual(describeUsageEvent(event({ eventType: 'data.sync.completed', metadata: null })), {
    key: 'plan.history.import-summary',
    values: { count: 0 },
    parts: [],
  })
})
