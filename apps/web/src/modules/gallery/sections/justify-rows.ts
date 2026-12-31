export interface JustifiedRow {
  /** Indices into the input, in order */
  indices: number[]
  height: number
}

/**
 * Lay photos out in rows that fill the container width, keeping each photo's aspect ratio.
 * Rows aim for `targetHeight`; the last row keeps the target height instead of stretching.
 */
export const justifyRows = (
  aspects: readonly number[],
  containerWidth: number,
  targetHeight: number,
  gap: number,
): JustifiedRow[] => {
  if (aspects.length === 0 || containerWidth <= 0) {
    return []
  }

  const rows: JustifiedRow[] = []
  let current: number[] = []
  let aspectSum = 0

  for (let i = 0; i < aspects.length; i++) {
    const aspect = aspects[i] > 0 ? aspects[i] : 1
    current.push(i)
    aspectSum += aspect
    const widthAtTarget = aspectSum * targetHeight + gap * (current.length - 1)
    if (widthAtTarget >= containerWidth) {
      rows.push({ indices: current, height: (containerWidth - gap * (current.length - 1)) / aspectSum })
      current = []
      aspectSum = 0
    }
  }

  if (current.length > 0) {
    const fitHeight = (containerWidth - gap * (current.length - 1)) / aspectSum
    rows.push({ indices: current, height: Math.min(targetHeight, fitHeight) })
  }

  return rows
}

export const rowsHeight = (rows: readonly JustifiedRow[], gap: number) =>
  rows.reduce((acc, row) => acc + row.height, 0) + gap * Math.max(0, rows.length - 1)

/** Height of a masonry block: each photo goes into the shortest column. */
export const estimateMasonryHeight = (
  aspects: readonly number[],
  containerWidth: number,
  columnWidth: number,
  gap: number,
) => {
  const columns = Math.max(1, Math.floor((containerWidth + gap) / (columnWidth + gap)))
  const actualWidth = (containerWidth - gap * (columns - 1)) / columns
  const heights = Array.from<number>({ length: columns }).fill(0)
  for (const aspect of aspects) {
    let shortest = 0
    for (let c = 1; c < columns; c++) {
      if (heights[c] < heights[shortest]) {
        shortest = c
      }
    }
    heights[shortest] += (heights[shortest] > 0 ? gap : 0) + actualWidth / (aspect > 0 ? aspect : 1)
  }
  return Math.max(0, ...heights)
}
