import type { JustifiedRow } from './justify-rows'

export interface RowRange {
  /** First row to render */
  start: number
  /** One past the last row to render */
  end: number
  /** Height of the rows above `start`, gaps included: the space to leave above the rendered rows */
  offsetTop: number
  /** Height of all rows with the gaps between them */
  totalHeight: number
}

/**
 * The rows of a block that meet the viewport widened by `overscan` on both sides.
 * `viewportTop`/`viewportBottom` are measured from the top of the block.
 */
export const visibleRowRange = (
  rowHeights: readonly number[],
  gap: number,
  viewportTop: number,
  viewportBottom: number,
  overscan: number,
): RowRange => {
  const top = viewportTop - overscan
  const bottom = viewportBottom + overscan
  let start = -1
  let end = 0
  let offsetTop = 0
  let y = 0
  for (let i = 0; i < rowHeights.length; i++) {
    const rowBottom = y + rowHeights[i]
    if (y < bottom && rowBottom > top) {
      if (start === -1) {
        start = i
        offsetTop = y
      }
      end = i + 1
    }
    y = rowBottom + gap
  }
  const totalHeight = rowHeights.length > 0 ? y - gap : 0
  if (start === -1) {
    return { start: 0, end: 0, offsetTop: 0, totalHeight }
  }
  return { start, end, offsetTop, totalHeight }
}

/** Distance from the top of the block to the middle of the row holding item `index`; null when no row holds it. */
export const rowCenterOfItem = (rows: readonly JustifiedRow[], gap: number, index: number): number | null => {
  let y = 0
  for (const row of rows) {
    if (row.indices.includes(index)) {
      return y + row.height / 2
    }
    y += row.height + gap
  }
  return null
}
