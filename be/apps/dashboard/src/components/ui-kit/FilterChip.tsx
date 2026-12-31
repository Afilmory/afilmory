import { clsxm } from '@afilmory/utils'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'

type FilterChipProps = Omit<ComponentPropsWithoutRef<'button'>, 'type'> & {
  active?: boolean
  /** warn = an attention filter ("Needs attention"), orange label and count. */
  tone?: 'neutral' | 'warn'
  icon?: ReactNode
  count?: ReactNode
  /** Trailing glyph, e.g. a chevron for chips that open a picker. */
  trailing?: ReactNode
}

/** 28px rounded filter toggle for list pages; active fills grey, count trails the label. */
export function FilterChip({
  active = false,
  tone = 'neutral',
  icon,
  count,
  trailing,
  className,
  children,
  ...buttonProps
}: FilterChipProps) {
  const isWarn = tone === 'warn'
  return (
    <button
      type="button"
      aria-pressed={active}
      className={clsxm(
        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px] leading-none font-medium whitespace-nowrap',
        'transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
        active
          ? 'border-fill-secondary bg-fill-secondary text-text'
          : 'border-fill-tertiary text-text-secondary hover:bg-fill/30 hover:text-text',
        isWarn && 'text-orange hover:text-orange',
        className,
      )}
      {...buttonProps}
    >
      {icon}
      {children}
      {count === undefined || count === null ? null : (
        <span className={isWarn ? 'text-orange' : 'text-text-tertiary'}>{count}</span>
      )}
      {trailing}
    </button>
  )
}
