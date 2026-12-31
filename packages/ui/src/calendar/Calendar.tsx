import { clsxm } from '@afilmory/utils'
import { useEffect, useMemo, useRef, useState } from 'react'

import type { YearMonth } from './calendar-model'
import { addMonths, firstOfMonth, moveDate, sameMonth, shiftMonthKeepDay, yearMonthOf } from './calendar-model'
import { DayGrid } from './DayGrid'
import { dateFormatter, utcDate } from './format'
import { MonthGrid } from './MonthGrid'

export interface CalendarLabels {
  previousMonth: string
  nextMonth: string
  previousYear: string
  nextYear: string
  chooseMonth: string
}

export interface CalendarProps {
  locale: string
  month: YearMonth
  onMonthChange: (month: YearMonth) => void
  rangeStart?: string | null
  rangeEnd?: string | null
  onSelect: (iso: string) => void
  isDayMarked?: (iso: string) => boolean
  isMonthMarked?: (month: YearMonth) => boolean
  labels: CalendarLabels
  className?: string
}

const NavButton = ({ label, icon, onClick }: { label: string, icon: string, onClick: () => void }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className="text-text-secondary hover:bg-fill-tertiary hover:text-text focus-visible:outline-accent flex size-7 items-center justify-center rounded-md transition-colors duration-200 focus-visible:outline-2"
  >
    <i className={clsxm(icon, 'text-base')} aria-hidden="true" />
  </button>
)

export const Calendar = ({
  locale,
  month,
  onMonthChange,
  rangeStart,
  rangeEnd,
  onSelect,
  isDayMarked,
  isMonthMarked,
  labels,
  className,
}: CalendarProps) => {
  const [view, setView] = useState<'days' | 'months'>('days')
  const [focused, setFocused] = useState<string | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const keyboardRef = useRef(false)

  const inMonth = (iso: string | null | undefined): iso is string => {
    const target = iso ? yearMonthOf(iso) : null
    return !!target && sameMonth(target, month)
  }
  const activeDay = inMonth(focused)
    ? focused
    : inMonth(rangeStart)
      ? rangeStart
      : inMonth(rangeEnd)
        ? rangeEnd
        : firstOfMonth(month)

  useEffect(() => {
    if (!keyboardRef.current) {
      return
    }
    keyboardRef.current = false
    gridRef.current?.querySelector<HTMLElement>(`[data-iso="${activeDay}"]`)?.focus()
  }, [activeDay])

  const title = useMemo(
    () => dateFormatter(locale, { year: 'numeric', month: 'long' }).format(utcDate(month.year, month.month)),
    [locale, month],
  )
  const yearTitle = useMemo(
    () => dateFormatter(locale, { year: 'numeric' }).format(utcDate(month.year, 1)),
    [locale, month.year],
  )

  const moveFocus = (iso: string) => {
    keyboardRef.current = true
    setFocused(iso)
    const target = yearMonthOf(iso)
    if (target && !sameMonth(target, month)) {
      onMonthChange(target)
    }
  }

  const showDays = view === 'days'
  const step = showDays ? 1 : 12

  return (
    <div className={clsxm('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between">
        <NavButton
          label={showDays ? labels.previousMonth : labels.previousYear}
          icon="i-mingcute-left-line"
          onClick={() => onMonthChange(addMonths(month, -step))}
        />
        <button
          type="button"
          aria-label={labels.chooseMonth}
          aria-expanded={!showDays}
          onClick={() => setView(showDays ? 'months' : 'days')}
          className="text-text hover:bg-fill-tertiary focus-visible:outline-accent flex h-7 items-center gap-1 rounded-md px-2 text-sm font-medium tabular-nums transition-colors duration-200 focus-visible:outline-2"
        >
          <span aria-live="polite">{showDays ? title : yearTitle}</span>
          <i
            className={clsxm(
              'i-mingcute-down-line text-text-tertiary text-xs transition-transform duration-200',
              !showDays && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
        <NavButton
          label={showDays ? labels.nextMonth : labels.nextYear}
          icon="i-mingcute-right-line"
          onClick={() => onMonthChange(addMonths(month, step))}
        />
      </div>
      <div ref={gridRef}>
        {showDays ? (
          <DayGrid
            locale={locale}
            month={month}
            focused={activeDay}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            isDayMarked={isDayMarked}
            onSelect={onSelect}
            onMoveFocus={(delta, unit) =>
              moveFocus(unit === 'month' ? shiftMonthKeepDay(activeDay, delta) : moveDate(activeDay, delta))}
            onFocusDay={setFocused}
          />
        ) : (
          <MonthGrid
            locale={locale}
            month={month}
            rangeStart={rangeStart}
            rangeEnd={rangeEnd}
            isMonthMarked={isMonthMarked}
            onPick={(picked) => {
              onMonthChange(picked)
              setView('days')
            }}
          />
        )}
      </div>
    </div>
  )
}
