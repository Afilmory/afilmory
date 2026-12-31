import { clsxm } from '@afilmory/utils'
import { useMemo } from 'react'

import type { YearMonth } from './calendar-model'
import { monthGrid, rangeRole, weekdayOf, weekStartFor } from './calendar-model'
import { dateFormatter, localTodayIso, utcDate } from './format'

interface DayGridProps {
  locale: string
  month: YearMonth
  focused: string
  rangeStart?: string | null
  rangeEnd?: string | null
  isDayMarked?: (iso: string) => boolean
  onSelect: (iso: string) => void
  onMoveFocus: (delta: number, unit: 'day' | 'month') => void
  onFocusDay: (iso: string) => void
}

const ARROW_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

export const DayGrid = ({
  locale,
  month,
  focused,
  rangeStart,
  rangeEnd,
  isDayMarked,
  onSelect,
  onMoveFocus,
  onFocusDay,
}: DayGridProps) => {
  const weekStart = useMemo(() => weekStartFor(locale), [locale])
  const cells = useMemo(() => monthGrid(month, weekStart), [month, weekStart])
  const weeks = useMemo(() => Array.from({ length: 6 }, (_, row) => cells.slice(row * 7, row * 7 + 7)), [cells])
  const weekdays = useMemo(() => {
    const narrow = dateFormatter(locale, { weekday: 'narrow' })
    const long = dateFormatter(locale, { weekday: 'long' })
    return Array.from({ length: 7 }, (_, index) => {
      const date = utcDate(2023, 1, 1 + ((weekStart + index) % 7))
      return { narrow: narrow.format(date), long: long.format(date) }
    })
  }, [locale, weekStart])
  const fullDate = useMemo(() => dateFormatter(locale, { dateStyle: 'full' }), [locale])
  const today = localTodayIso()

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const offset = (weekdayOf(focused) - weekStart + 7) % 7
    if (event.key in ARROW_STEPS) {
      onMoveFocus(ARROW_STEPS[event.key], 'day')
    }
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      onMoveFocus((event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1), 'month')
    }
    else if (event.key === 'Home') {
      onMoveFocus(-offset, 'day')
    }
    else if (event.key === 'End') {
      onMoveFocus(6 - offset, 'day')
    }
    else {
      return
    }
    event.preventDefault()
  }

  return (
    <div role="grid" className="flex flex-col" onKeyDown={handleKeyDown}>
      <div role="row" className="grid grid-cols-7">
        {weekdays.map(weekday => (
          <span
            key={weekday.long}
            role="columnheader"
            aria-label={weekday.long}
            className="text-text-tertiary flex h-7 items-center justify-center text-[11px] font-medium"
          >
            {weekday.narrow}
          </span>
        ))}
      </div>
      {weeks.map(week => (
        <div key={week[0].iso} role="row" className="grid grid-cols-7">
          {week.map((cell) => {
            const role = rangeRole(cell.iso, rangeStart, rangeEnd)
            const endpoint = role === 'single' || role === 'start' || role === 'end'
            const parts = cell.iso.split('-').map(Number)
            return (
              <div
                key={cell.iso}
                role="gridcell"
                aria-selected={role !== null}
                className="relative flex h-9 items-center justify-center"
              >
                {role !== null && role !== 'single' && (
                  <span
                    aria-hidden="true"
                    className={clsxm(
                      'bg-accent/15 absolute inset-y-0.5',
                      role === 'start' ? 'right-0 left-1/2' : role === 'end' ? 'right-1/2 left-0' : 'inset-x-0',
                    )}
                  />
                )}
                <button
                  type="button"
                  data-iso={cell.iso}
                  tabIndex={cell.iso === focused ? 0 : -1}
                  aria-label={fullDate.format(utcDate(parts[0], parts[1], parts[2]))}
                  aria-current={cell.iso === today ? 'date' : undefined}
                  onClick={() => onSelect(cell.iso)}
                  onFocus={() => onFocusDay(cell.iso)}
                  className={clsxm(
                    'outline-accent relative z-1 flex size-8 items-center justify-center rounded-full text-[13px] tabular-nums outline-offset-1 transition-colors duration-200 focus-visible:outline-2',
                    endpoint
                      ? 'bg-accent font-medium text-white'
                      : cell.inMonth
                        ? 'text-text hover:bg-fill-tertiary'
                        : 'text-text-quaternary hover:bg-fill-quaternary',
                    !endpoint && cell.iso === today && 'text-accent font-semibold',
                  )}
                >
                  {cell.day}
                  {isDayMarked?.(cell.iso) && (
                    <span
                      aria-hidden="true"
                      className={clsxm(
                        'absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full',
                        endpoint ? 'bg-white/80' : cell.inMonth ? 'bg-text-secondary' : 'bg-text-quaternary',
                      )}
                    />
                  )}
                </button>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
