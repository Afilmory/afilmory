import type { DateRange } from '../dateRangeUtils'

export type DateRangeEnd = 'from' | 'to'

export interface RangePick {
  range: DateRange
  editing: DateRangeEnd | null
}

/** One click in the range calendar: picking the start moves on to the end; picking the end closes, unless it falls before the start. */
export const pickRangeDay = (range: DateRange | null, editing: DateRangeEnd, day: string): RangePick => {
  const from = range?.from ?? null
  const to = range?.to ?? null
  if (editing === 'from') {
    return { range: { from: day, to: to && day > to ? null : to }, editing: 'to' }
  }
  if (from && day < from) {
    return { range: { from: day, to: null }, editing: 'to' }
  }
  return { range: { from, to: day }, editing: null }
}
