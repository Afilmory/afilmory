/** "2 hours ago" inside a day, else "Dec 29" ("Dec 29, 2025" in another year), in the UI language. */
export function formatCommentTime(iso: string, locale: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }
  const diffSeconds = Math.round((date.getTime() - now.getTime()) / 1000)
  if (diffSeconds > -60 * 60 * 24) {
    const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    if (diffSeconds > -60) {
      return relative.format(0, 'second')
    }
    if (diffSeconds > -60 * 60) {
      return relative.format(Math.round(diffSeconds / 60), 'minute')
    }
    return relative.format(Math.round(diffSeconds / 3600), 'hour')
  }
  return formatShortDate(date, locale, now)
}

/** "Dec 29" for a date this year, "Dec 29, 2025" otherwise. */
export function formatShortDate(value: Date | string, locale: string, now: Date = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(date.getTime())) {
    return String(value)
  }
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date)
}
