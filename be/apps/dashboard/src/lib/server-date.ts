/**
 * Core stores times as Postgres `timestamp` (no zone) holding UTC, and some endpoints return them as they come out
 * of the driver: "2026-12-31 09:58:19.935". `new Date()` reads that as local time, which puts every time off by the
 * browser's UTC offset. This reads a time without a zone as UTC; a time with a zone (ISO "…Z", "+08:00") is kept.
 */
const NAIVE_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d+))?$/

export function parseServerDate(value: string | number | Date): Date {
  if (typeof value !== 'string') {
    return new Date(value)
  }
  const naive = NAIVE_TIMESTAMP.exec(value.trim())
  if (!naive) {
    return new Date(value)
  }
  const [, day, time, fraction] = naive
  const millis = fraction ? `.${fraction.slice(0, 3).padEnd(3, '0')}` : ''
  return new Date(`${day}T${time}${millis}Z`)
}
