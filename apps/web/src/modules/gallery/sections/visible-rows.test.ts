import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { rowCenterOfItem, visibleRowRange } from './visible-rows'

const rows = [100, 100, 100, 100, 100]
// Row tops: 0, 110, 220, 330, 440; total 540.

describe('visibleRowRange', () => {
  it('renders only the rows that meet the viewport, offset by the rows above', () => {
    assert.deepEqual(visibleRowRange(rows, 10, 200, 300, 0), { start: 1, end: 3, offsetTop: 110, totalHeight: 540 })
  })

  it('widens the range by the overscan', () => {
    assert.deepEqual(visibleRowRange(rows, 10, 200, 300, 120), { start: 0, end: 4, offsetTop: 0, totalHeight: 540 })
  })

  it('renders nothing when the viewport is far above or below', () => {
    const above = visibleRowRange(rows, 10, -2000, -1000, 100)
    assert.equal(above.end - above.start, 0)
    const below = visibleRowRange(rows, 10, 2000, 3000, 100)
    assert.equal(below.end - below.start, 0)
    assert.equal(below.totalHeight, 540)
  })

  it('handles no rows', () => {
    assert.deepEqual(visibleRowRange([], 10, 0, 500, 100), { start: 0, end: 0, offsetTop: 0, totalHeight: 0 })
  })
})

describe('rowCenterOfItem', () => {
  it('gives the vertical centre of the row holding an item', () => {
    const justified = [
      { indices: [0, 1], height: 100 },
      { indices: [2, 3, 4], height: 80 },
    ]
    assert.equal(rowCenterOfItem(justified, 10, 0), 50)
    assert.equal(rowCenterOfItem(justified, 10, 3), 150)
    assert.equal(rowCenterOfItem(justified, 10, 9), null)
  })
})
