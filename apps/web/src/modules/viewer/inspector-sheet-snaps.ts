/** The two heights of the phone info sheet: a glance at the shooting details, and the whole panel. */
export interface InspectorSheetSnaps {
  compact: number
  expanded: number
}

export type InspectorSheetSnap = keyof InspectorSheetSnaps

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const TOP_GAP = 24
const FLICK_VELOCITY = 500
const CLOSE_RATIO = 0.7

export const resolveInspectorSheetSnaps = (viewportHeight: number): InspectorSheetSnaps => {
  const expanded = Math.round(Math.max(Math.min(viewportHeight * 0.92, viewportHeight - TOP_GAP), 0))
  const compact = Math.round(clamp(viewportHeight * 0.45, Math.min(300, expanded), expanded))
  return { compact, expanded }
}

/** Sheet height while the grabber is dragged; `deltaY` is the finger's travel, positive downwards. */
export const dragSheetHeight = ({
  startHeight,
  deltaY,
  snaps,
}: {
  startHeight: number
  deltaY: number
  snaps: InspectorSheetSnaps
}) => {
  const next = startHeight - deltaY
  if (next <= snaps.expanded) {
    return Math.max(next, 0)
  }
  const overshoot = next - snaps.expanded
  return snaps.expanded + overshoot / (1 + overshoot / 80)
}

/** Where the sheet goes on release; `velocity` is in px/s, positive when the sheet is growing. */
export const settleInspectorSheet = ({
  height,
  velocity,
  snaps,
}: {
  height: number
  velocity: number
  snaps: InspectorSheetSnaps
}): InspectorSheetSnap | 'closed' => {
  if (velocity > FLICK_VELOCITY) {
    return 'expanded'
  }
  if (velocity < -FLICK_VELOCITY) {
    return height > snaps.compact ? 'compact' : 'closed'
  }
  if (height < snaps.compact * CLOSE_RATIO) {
    return 'closed'
  }
  return height - snaps.compact < snaps.expanded - height ? 'compact' : 'expanded'
}
