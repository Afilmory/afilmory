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
