import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'

import type { StatusTone } from './tones'
import { TONE_PILL_CLASS } from './tones'

type StatusBadgeProps = {
  tone?: StatusTone
  icon?: ReactNode
  className?: string
  children: ReactNode
}

/** 20px pill naming a state in the owner's words ("Live", "File missing"), never the raw enum. */
export function StatusBadge({ tone = 'neutral', icon, className, children }: StatusBadgeProps) {
  return (
    <span
      className={clsxm(
        'inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-xs leading-none font-medium whitespace-nowrap',
        TONE_PILL_CLASS[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  )
}
