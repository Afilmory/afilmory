export interface YearMonth {
  year: number
  month: number
}

export interface DayCell {
  iso: string
  day: number
  inMonth: boolean
}

export type RangeRole = 'single' | 'start' | 'end' | 'inside'

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

const pad = (value: number) => String(value).padStart(2, '0')

export const toIsoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`

const fromUtc = (time: number) => {
  const date = new Date(time)
  return toIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

export const parseIsoDate = (iso: string | null | undefined) => {
  const match = iso ? ISO_DATE.exec(iso) : null
  if (!match) {
    return null
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null
  }
  return { year, month, day }
}

export const yearMonthOf = (iso: string): YearMonth | null => {
  const parts = parseIsoDate(iso)
  return parts ? { year: parts.year, month: parts.month } : null
}

export const sameMonth = (a: YearMonth, b: YearMonth) => a.year === b.year && a.month === b.month

export const addMonths = ({ year, month }: YearMonth, delta: number): YearMonth => {
  const index = year * 12 + (month - 1) + delta
  return { year: Math.floor(index / 12), month: (((index % 12) + 12) % 12) + 1 }
}

export const moveDate = (iso: string, days: number) => {
  const parts = parseIsoDate(iso)
  if (!parts) {
    return iso
  }
  return fromUtc(Date.UTC(parts.year, parts.month - 1, parts.day) + days * DAY_MS)
}

/** The same day of another month, clamped to that month's length. */
export const shiftMonthKeepDay = (iso: string, delta: number) => {
  const parts = parseIsoDate(iso)
  if (!parts) {
    return iso
  }
  const target = addMonths(parts, delta)
  return toIsoDate(target.year, target.month, Math.min(parts.day, daysInMonth(target)))
}

export const firstOfMonth = ({ year, month }: YearMonth) => toIsoDate(year, month, 1)

export const daysInMonth = ({ year, month }: YearMonth) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Weekday index (0 = Sunday) of an ISO date. */
export const weekdayOf = (iso: string) => {
  const parts = parseIsoDate(iso)
  return parts ? new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay() : 0
}

/** Six weeks, so the grid keeps its height from month to month. */
export const monthGrid = (month: YearMonth, weekStart: number): DayCell[] => {
  const first = Date.UTC(month.year, month.month - 1, 1)
  const lead = (new Date(first).getUTCDay() - weekStart + 7) % 7
  return Array.from({ length: 42 }, (_, index) => {
    const iso = fromUtc(first + (index - lead) * DAY_MS)
    const parts = parseIsoDate(iso)!
    return { iso, day: parts.day, inMonth: parts.month === month.month && parts.year === month.year }
  })
}

export const rangeRole = (
  iso: string,
  from: string | null | undefined,
  to: string | null | undefined,
): RangeRole | null => {
  if (from && to && from !== to) {
    if (iso === from) {
      return 'start'
    }
    if (iso === to) {
      return 'end'
    }
    return iso > from && iso < to ? 'inside' : null
  }
  return iso === (from || to) ? 'single' : null
}

const SUNDAY_FIRST_REGIONS = new Set(['US', 'CA', 'JP', 'KR', 'TW', 'HK', 'MO', 'IL', 'BR', 'MX', 'PH', 'IN'])

/** First day of the week for a locale (0 = Sunday, 1 = Monday). */
export const weekStartFor = (locale: string) => {
  try {
    const intlLocale = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { firstDay: number }
      weekInfo?: { firstDay: number }
    }
    const info = intlLocale.getWeekInfo?.() ?? intlLocale.weekInfo
    if (info) {
      return info.firstDay % 7
    }
    const region = intlLocale.maximize().region
    return region && SUNDAY_FIRST_REGIONS.has(region) ? 0 : 1
  }
  catch {
    return 1
  }
}
