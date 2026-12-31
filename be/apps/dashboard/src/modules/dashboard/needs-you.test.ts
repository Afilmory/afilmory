import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { buildNeedsYou } from './needs-you'

const storageNear = { reason: 'storage' as const, used: 83, limit: 100, unit: 'bytes' as const, nearingLimit: true }
const photosOver = {
  reason: 'library_items' as const,
  used: 1001,
  limit: 1000,
  unit: 'count' as const,
  nearingLimit: true,
}
const processNear = {
  reason: 'monthly_process' as const,
  used: 90,
  limit: 100,
  unit: 'count' as const,
  nearingLimit: true,
}

it('returns no rows when every source is calm', () => {
  const result = buildNeedsYou({
    conflicts: [],
    usage: {
      planName: 'Free',
      dimensions: [{ reason: 'storage', used: 1, limit: 100, unit: 'bytes', nearingLimit: false }],
    },
    subscription: { status: 'active', currentPeriodEnd: null },
    domains: [{ domain: 'photos.example.com', status: 'verified' }],
    pendingReports: 0,
    newComments: { count: 0, more: false, since: '2026-12-29T00:00:00.000Z', authors: [], firstPhotoTitle: null },
  })
  assert.deepEqual(result, { rows: [], more: 0 })
})

it('returns no rows when nothing has loaded yet', () => {
  assert.deepEqual(buildNeedsYou({}), { rows: [], more: 0 })
})

it('counts conflicts by type in one attention row that opens the Photos filter', () => {
  const { rows } = buildNeedsYou({
    conflicts: [
      { type: 'missing-in-storage' },
      { type: 'missing-in-storage' },
      { type: 'metadata-mismatch' },
      { type: null },
    ],
  })
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0], {
    id: 'photos',
    kind: 'photos',
    tone: 'warn',
    href: '/photos?filter=attention',
    total: 4,
    missing: 2,
    changed: 1,
    duplicate: 0,
  })
})

it('orders rows red, then orange, then info, then neutral', () => {
  const { rows } = buildNeedsYou({
    newComments: {
      count: 3,
      more: false,
      since: '2026-12-29T00:00:00.000Z',
      authors: ['Ren', 'Yui'],
      firstPhotoTitle: 'Kyoto',
    },
    domains: [{ domain: 'photos.example.com', status: 'pending' }],
    conflicts: [{ type: 'missing-in-storage' }],
    usage: { planName: 'Pro', dimensions: [storageNear, photosOver, processNear] },
    pendingReports: 1,
  })
  assert.deepEqual(
    rows.map(row => [row.id, row.tone]),
    [
      ['usage-library_items', 'bad'],
      ['photos', 'warn'],
      ['usage-storage', 'warn'],
      ['reports', 'warn'],
      ['comments', 'info'],
    ],
  )
})

it('keeps at most five rows and says how many more there are', () => {
  const { rows, more } = buildNeedsYou({
    conflicts: [{ type: 'metadata-mismatch' }],
    usage: { planName: 'Pro', dimensions: [storageNear, photosOver] },
    subscription: { status: 'billing_retry', currentPeriodEnd: '2027-01-20T00:00:00.000Z' },
    domains: [
      { domain: 'a.example.com', status: 'pending' },
      { domain: 'b.example.com', status: 'disabled' },
    ],
    pendingReports: 2,
    newComments: {
      count: 4,
      more: false,
      since: '2026-12-29T00:00:00.000Z',
      authors: ['Ren'],
      firstPhotoTitle: 'Kyoto',
    },
  })
  assert.equal(rows.length, 5)
  assert.equal(more, 3)
  assert.deepEqual(
    rows.map(row => row.id),
    ['usage-library_items', 'subscription', 'photos', 'usage-storage', 'domain-b.example.com'],
  )
})

it('maps each source to where it is fixed', () => {
  const { rows } = buildNeedsYou({
    subscription: { status: 'cancel_scheduled', currentPeriodEnd: '2027-01-20T00:00:00.000Z' },
    domains: [{ domain: 'a.example.com', status: 'pending' }],
    pendingReports: 1,
    newComments: {
      count: 1,
      more: false,
      since: '2026-12-29T00:00:00.000Z',
      authors: ['Ren'],
      firstPhotoTitle: 'Kyoto',
    },
  })
  assert.deepEqual(
    rows.map(row => [row.id, row.href]),
    [
      ['subscription', '/plan'],
      ['reports', '/comments?tab=reports'],
      ['comments', '/comments?filter=new'],
      ['domain-a.example.com', '/domain'],
    ],
  )
})

it('flags only the subscription states that need the owner', () => {
  for (const status of ['active', 'expired', 'revoked', 'pending', 'conflict']) {
    assert.deepEqual(buildNeedsYou({ subscription: { status, currentPeriodEnd: null } }).rows, [], status)
  }
  assert.equal(buildNeedsYou({ subscription: { status: 'grace_period', currentPeriodEnd: null } }).rows[0]?.tone, 'bad')
  assert.equal(
    buildNeedsYou({ subscription: { status: 'billing_retry', currentPeriodEnd: null } }).rows[0]?.tone,
    'bad',
  )
  assert.equal(
    buildNeedsYou({ subscription: { status: 'cancel_scheduled', currentPeriodEnd: null } }).rows[0]?.tone,
    'warn',
  )
})

it('treats a used allowance with no limit left as over, and ignores unlimited ones', () => {
  const { rows } = buildNeedsYou({
    usage: {
      planName: 'Free',
      dimensions: [
        { reason: 'storage', used: 5, limit: 0, unit: 'bytes', nearingLimit: false },
        { reason: 'library_items', used: 5000, limit: null, unit: 'count', nearingLimit: false },
      ],
    },
  })
  assert.deepEqual(
    rows.map(row => [row.id, row.tone, row.kind === 'usage' ? row.status : null]),
    [['usage-storage', 'bad', 'over']],
  )
})
