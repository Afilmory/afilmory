import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- packages/ui has no vitest; run with `pnpm exec tsx --test`
import { describe, it } from 'node:test'

import {
  addMonths,
  monthGrid,
  moveDate,
  parseIsoDate,
  rangeRole,
  shiftMonthKeepDay,
  toIsoDate,
  weekStartFor,
} from './calendar-model'

describe('iso dates', () => {
  it('round-trips and rejects impossible days', () => {
    assert.equal(toIsoDate(2024, 2, 9), '2024-02-09')
    assert.deepEqual(parseIsoDate('2024-02-29'), { year: 2024, month: 2, day: 29 })
    assert.equal(parseIsoDate('2023-02-29'), null)
    assert.equal(parseIsoDate('nope'), null)
  })

  it('moves across month and year ends', () => {
    assert.equal(moveDate('2024-12-31', 1), '2025-01-01')
    assert.equal(moveDate('2024-03-01', -1), '2024-02-29')
    assert.equal(moveDate('2024-01-10', -7), '2024-01-03')
  })

  it('keeps the day when paging months, clamped to the shorter month', () => {
    assert.equal(shiftMonthKeepDay('2024-01-31', 1), '2024-02-29')
    assert.equal(shiftMonthKeepDay('2024-03-15', -3), '2023-12-15')
  })

  it('adds months across years', () => {
    assert.deepEqual(addMonths({ year: 2024, month: 12 }, 1), { year: 2025, month: 1 })
    assert.deepEqual(addMonths({ year: 2024, month: 1 }, -1), { year: 2023, month: 12 })
    assert.deepEqual(addMonths({ year: 2024, month: 5 }, -17), { year: 2022, month: 12 })
  })
})

describe('monthGrid', () => {
  it('always has six weeks starting on the week start', () => {
    const grid = monthGrid({ year: 2024, month: 9 }, 1)
    assert.equal(grid.length, 42)
    assert.deepEqual(grid[0], { iso: '2024-08-26', day: 26, inMonth: false })
    assert.deepEqual(grid[6], { iso: '2024-09-01', day: 1, inMonth: true })
    assert.equal(grid.filter(cell => cell.inMonth).length, 30)
  })

  it('starts on Sunday when asked', () => {
    const grid = monthGrid({ year: 2024, month: 9 }, 0)
    assert.deepEqual(grid[0], { iso: '2024-09-01', day: 1, inMonth: true })
  })
})

describe('rangeRole', () => {
  it('names the ends and the inside of a range', () => {
    assert.equal(rangeRole('2024-05-01', '2024-05-01', '2024-05-09'), 'start')
    assert.equal(rangeRole('2024-05-09', '2024-05-01', '2024-05-09'), 'end')
    assert.equal(rangeRole('2024-05-04', '2024-05-01', '2024-05-09'), 'inside')
    assert.equal(rangeRole('2024-05-10', '2024-05-01', '2024-05-09'), null)
  })

  it('treats a one-day range and a lone end as single', () => {
    assert.equal(rangeRole('2024-05-01', '2024-05-01', '2024-05-01'), 'single')
    assert.equal(rangeRole('2024-05-01', '2024-05-01', null), 'single')
    assert.equal(rangeRole('2024-05-01', null, '2024-05-01'), 'single')
    assert.equal(rangeRole('2024-05-02', '2024-05-01', null), null)
  })
})

describe('weekStartFor', () => {
  it('starts weeks on Sunday in the US and Monday in mainland China', () => {
    assert.equal(weekStartFor('en-US'), 0)
    assert.equal(weekStartFor('zh-CN'), 1)
  })
})
