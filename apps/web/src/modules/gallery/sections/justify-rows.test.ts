import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { estimateMasonryHeight, justifyRows, rowsHeight } from './justify-rows'

const sumWidth = (aspects: number[], row: { indices: number[], height: number }, gap: number) =>
  row.indices.reduce((acc, i) => acc + aspects[i] * row.height, 0) + gap * (row.indices.length - 1)

describe('justifyRows', () => {
  const aspects = [1.5, 0.67, 1.5, 1, 1.78, 0.75, 1.33, 1.5]

  it('fills every full row to the container width', () => {
    const rows = justifyRows(aspects, 1000, 240, 4)
    for (const row of rows.slice(0, -1)) {
      assert.ok(Math.abs(sumWidth(aspects, row, 4) - 1000) < 0.5)
    }
  })

  it('keeps every photo exactly once, in order', () => {
    const rows = justifyRows(aspects, 1000, 240, 4)
    assert.deepEqual(
      rows.flatMap(r => r.indices),
      aspects.map((_, i) => i),
    )
  })

  it('does not stretch the last row past the target height', () => {
    const rows = justifyRows([1, 1], 1000, 240, 4)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].height, 240)
  })

  it('shrinks a lone panorama to fit the width', () => {
    const rows = justifyRows([8], 800, 240, 4)
    assert.equal(rows[0].height, 100)
  })

  it('returns no rows for no photos or no width', () => {
    assert.deepEqual(justifyRows([], 1000, 240, 4), [])
    assert.deepEqual(justifyRows([1], 0, 240, 4), [])
  })

  it('sums row heights with gaps', () => {
    assert.equal(
      rowsHeight(
        [
          { indices: [0], height: 100 },
          { indices: [1], height: 50 },
        ],
        4,
      ),
      154,
    )
  })
})

describe('estimateMasonryHeight', () => {
  it('places each photo in the shortest column', () => {
    // two columns of width 100: heights 100, 50, then 200 goes under the 50
    assert.equal(estimateMasonryHeight([1, 2, 0.5], 204, 100, 4), 254)
  })
})
