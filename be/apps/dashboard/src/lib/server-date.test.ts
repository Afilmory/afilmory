import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { formatCommentTime } from '../modules/comments/format'
import { parseServerDate } from './server-date'

it('reads a naive Postgres timestamp as UTC', () => {
  assert.equal(parseServerDate('2026-12-31 09:58:19.935').getTime(), Date.UTC(2026, 11, 31, 9, 58, 19, 935))
  assert.equal(parseServerDate('2026-12-31T09:58:19').getTime(), Date.UTC(2026, 11, 31, 9, 58, 19))
  assert.equal(parseServerDate('2026-12-31 09:58').getTime(), Date.UTC(2026, 11, 31, 9, 58))
})

it('keeps microseconds from turning the time invalid', () => {
  assert.equal(parseServerDate('2026-12-31 09:58:19.935123').getTime(), Date.UTC(2026, 11, 31, 9, 58, 19, 935))
})

it('leaves times that carry a zone alone', () => {
  assert.equal(parseServerDate('2026-12-31T09:58:19.935Z').getTime(), Date.UTC(2026, 11, 31, 9, 58, 19, 935))
  assert.equal(parseServerDate('2026-12-31T17:58:19+08:00').getTime(), Date.UTC(2026, 11, 31, 9, 58, 19))
  assert.equal(parseServerDate('2026-12-31 09:58:19+00').getTime(), Date.UTC(2026, 11, 31, 9, 58, 19))
})

it('passes numbers and dates through, and marks junk invalid', () => {
  assert.equal(parseServerDate(1_000).getTime(), 1_000)
  assert.equal(parseServerDate(new Date(2_000)).getTime(), 2_000)
  assert.ok(Number.isNaN(parseServerDate('yesterday').getTime()))
})

it('shows a comment written two minutes ago as minutes, not hours, whatever the zone', () => {
  const now = new Date(Date.UTC(2026, 11, 31, 10, 0, 19, 935))
  assert.equal(formatCommentTime('2026-12-31 09:58:19.935', 'en', now), '2 minutes ago')
})
