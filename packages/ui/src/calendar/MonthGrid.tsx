import { clsxm } from '@afilmory/utils'
import { useMemo } from 'react'

import type { YearMonth } from './calendar-model'
import { yearMonthOf } from './calendar-model'
import { dateFormatter, utcDate } from './format'

interface MonthGridProps {
  locale: string
  month: YearMonth
  rangeStart?: string | null
  rangeEnd?: string | null
  isMonthMarked?: (month: YearMonth) => boolean
  onPick: (month: YearMonth) => void
}

const monthKey = (month: YearMonth | null) => (month ? month.year * 12 + month.month : null)

export const MonthGrid = ({ locale, month, rangeStart, rangeEnd, isMonthMarked, onPick }: MonthGridProps) => {
  const names = useMemo(() => {
    const short = dateFormatter(locale, { month: 'short' })
    const long = dateFormatter(locale, { year: 'numeric', month: 'long' })
    return Array.from({ length: 12 }, (_, index) => ({
      short: short.format(utcDate(2023, index + 1)),
      long: long.format(utcDate(month.year, index + 1)),
    }))
  }, [locale, month.year])
  const start = monthKey(rangeStart ? yearMonthOf(rangeStart) : null)
  const end = monthKey(rangeEnd ? yearMonthOf(rangeEnd) : null)

  return (
    <div className="grid grid-cols-3 gap-1 py-1">
      {names.map((name, index) => {
        const value = { year: month.year, month: index + 1 }
        const key = monthKey(value)!
        const inRange = (start ?? end) !== null && key >= (start ?? end)! && key <= (end ?? start)!
        const current = index + 1 === month.month
        return (
          <button
            key={name.long}
            type="button"
            aria-label={name.long}
            aria-current={current ? 'date' : undefined}
            onClick={() => onPick(value)}
            className={clsxm(
              'outline-accent relative flex h-10 items-center justify-center rounded-md text-sm outline-offset-1 transition-colors duration-200 focus-visible:outline-2',
              inRange ? 'bg-accent/15 text-text' : 'text-text-secondary hover:bg-fill-tertiary hover:text-text',
              current && 'text-text font-medium',
            )}
          >
            {name.short}
            {isMonthMarked?.(value) && (
              <span
                aria-hidden="true"
                className="bg-text-secondary absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
