import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'

export type MeterTone = 'neutral' | 'warn' | 'bad'

const METER_BAR_CLASS: Record<MeterTone, string> = {
  neutral: 'bg-text-secondary',
  warn: 'bg-orange',
  bad: 'bg-red',
}

type MeterProps = {
  label: ReactNode
  /** The used amount, already formatted ("8.3 GB"). */
  value: ReactNode
  /** The limit text, already formatted and worded ("of 10 GB"). */
  limit?: ReactNode
  /** Used share of the limit, clamped to 0..1. */
  ratio: number
  tone?: MeterTone
  badge?: ReactNode
  action?: ReactNode
  /** Drop the card frame when the meter sits inside a Panel. */
  bare?: boolean
  className?: string
}

/** Usage meter: label + badge, "value of limit" (16/22 semibold), 6px bar coloured by tone, optional action. */
export function Meter({
  label,
  value,
  limit,
  ratio,
  tone = 'neutral',
  badge,
  action,
  bare = false,
  className,
}: MeterProps) {
  const percent = Math.round(Math.min(Math.max(Number.isFinite(ratio) ? ratio : 0, 0), 1) * 100)
  return (
    <div className={clsxm(!bare && 'border-fill-tertiary bg-background rounded-lg border px-4 py-3.5', className)}>
      {/* The label keeps its full text; a badge that does not fit beside it wraps below. */}
      <div className="text-text-secondary flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span className="min-w-0 break-words">{label}</span>
        {badge}
      </div>
      <div className="text-text mt-1 text-base leading-[22px] font-semibold">
        {value}
        {limit ? <small className="text-text-tertiary ml-1 text-xs font-normal">{limit}</small> : null}
      </div>
      <div
        className="bg-fill-secondary mt-2 h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={clsxm('h-full rounded-full', METER_BAR_CLASS[tone])} style={{ width: `${percent}%` }} />
      </div>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  )
}
