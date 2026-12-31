import { photoLoader } from '@afilmory/data'
import type { YearMonth } from '@afilmory/ui'
import { CalendarPopover, yearMonthOf } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { forwardRef, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toIntlLocale } from '~/modules/viewer/photo-caption'

import type { DateRange } from '../dateRangeUtils'
import { normalizeDateRange } from '../dateRangeUtils'
import type { DateRangeEnd } from './date-range-pick'
import { pickRangeDay } from './date-range-pick'
import { collectPhotoDays } from './photo-days'

const todayMonth = (): YearMonth => {
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth() + 1 }
}

interface EndButtonProps {
  label: string
  value: string | null
  placeholder: string
  active: boolean
  onClick: () => void
}

const EndButton = forwardRef<HTMLButtonElement, EndButtonProps>(
  ({ label, value, placeholder, active, onClick }, ref) => (
    <button
      ref={ref}
      type="button"
      aria-expanded={active}
      onClick={onClick}
      className={clsxm(
        'outline-accent flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2.5 text-left text-xs outline-offset-1 transition-colors duration-200 focus-visible:outline-2',
        active ? 'border-accent/40 bg-accent/10' : 'bg-fill-tertiary hover:bg-fill-secondary border-transparent',
      )}
    >
      <span className="text-text-tertiary shrink-0">{label}</span>
      <span className={clsxm('truncate tabular-nums', value ? 'text-text' : 'text-text-quaternary')}>
        {value ?? placeholder}
      </span>
    </button>
  ),
)

export const DateRangeField = ({
  value,
  onChange,
}: {
  value: DateRange | null
  onChange: (range: DateRange | null) => void
}) => {
  const { t, i18n } = useTranslation()
  const locale = toIntlLocale(i18n.language)
  const [editing, setEditing] = useState<DateRangeEnd | null>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const endButtonsRef = useRef<Record<DateRangeEnd, HTMLButtonElement | null>>({ from: null, to: null })
  const lastEndRef = useRef<DateRangeEnd>('from')
  const [month, setMonth] = useState<YearMonth>(todayMonth)
  const photoDays = useMemo(() => collectPhotoDays(photoLoader.getPhotos()), [])
  const display = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
    return (iso: string | null) => {
      const parts = iso?.split('-').map(Number)
      return parts ? format.format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))) : null
    }
  }, [locale])

  const from = value?.from ?? null
  const to = value?.to ?? null

  const toggle = (end: DateRangeEnd) => {
    if (editing === end) {
      setEditing(null)
      return
    }
    const anchor = (end === 'from' ? (from ?? to) : (to ?? from)) ?? photoDays.latest
    setMonth((anchor && yearMonthOf(anchor)) || todayMonth())
    lastEndRef.current = end
    setEditing(end)
  }

  const select = (day: string) => {
    if (!editing) {
      return
    }
    const next = pickRangeDay(value, editing, day)
    onChange(normalizeDateRange(next.range.from, next.range.to))
    setEditing(next.editing)
  }

  return (
    <CalendarPopover
      open={editing !== null}
      onOpenChange={open => !open && setEditing(null)}
      onInteractOutside={(event) => {
        if (rowRef.current?.contains(event.target as Node)) {
          event.preventDefault()
        }
      }}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        endButtonsRef.current[lastEndRef.current]?.focus({ preventScroll: true })
      }}
      locale={locale}
      month={month}
      onMonthChange={setMonth}
      rangeStart={from}
      rangeEnd={to}
      onSelect={select}
      isDayMarked={iso => photoDays.days.has(iso)}
      isMonthMarked={ym => photoDays.months.has(`${ym.year}-${String(ym.month).padStart(2, '0')}`)}
      labels={{
        previousMonth: t('gallery.filter.calendar-previous-month'),
        nextMonth: t('gallery.filter.calendar-next-month'),
        previousYear: t('gallery.filter.calendar-previous-year'),
        nextYear: t('gallery.filter.calendar-next-year'),
        chooseMonth: t('gallery.filter.calendar-choose-month'),
      }}
      contentClassName="z-210"
      anchor={(
        <div ref={rowRef} className="flex w-full items-center gap-1.5">
          <EndButton
            ref={(node) => {
              endButtonsRef.current.from = node
            }}
            label={t('gallery.filter.from')}
            value={display(from)}
            placeholder={t('gallery.filter.date-any')}
            active={editing === 'from'}
            onClick={() => toggle('from')}
          />
          <i className="i-mingcute-arrow-right-line text-text-quaternary shrink-0 text-xs" aria-hidden="true" />
          <EndButton
            ref={(node) => {
              endButtonsRef.current.to = node
            }}
            label={t('gallery.filter.to')}
            value={display(to)}
            placeholder={t('gallery.filter.date-any')}
            active={editing === 'to'}
            onClick={() => toggle('to')}
          />
        </div>
      )}
    />
  )
}
