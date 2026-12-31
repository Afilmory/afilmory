/** Number and month formatters in the UI language (spec D20); months arrive as "YYYY-MM". */
export type AnalyticsFormatters = {
  number: (value: number) => string
  shortMonth: (month: string) => string
  fullMonth: (month: string) => string
}

function monthDate(month: string): Date | null {
  const [year, monthNumber] = month.split('-').map(part => Number.parseInt(part, 10))
  if (!Number.isFinite(year) || !Number.isFinite(monthNumber) || monthNumber < 1 || monthNumber > 12) {
    return null
  }
  return new Date(Date.UTC(year, monthNumber - 1, 1))
}

export function createAnalyticsFormatters(locale: string): AnalyticsFormatters {
  const numberFormat = new Intl.NumberFormat(locale)
  const shortMonthFormat = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const fullMonthFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', timeZone: 'UTC' })
  return {
    number: value => numberFormat.format(value),
    shortMonth: (month) => {
      const date = monthDate(month)
      return date ? shortMonthFormat.format(date) : month
    },
    fullMonth: (month) => {
      const date = monthDate(month)
      return date ? fullMonthFormat.format(date) : month
    },
  }
}
