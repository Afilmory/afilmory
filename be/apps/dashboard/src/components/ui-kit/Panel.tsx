import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'

type PanelProps = {
  title?: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
  children?: ReactNode
}

/** Content section: sharp LinearBorderPanel on tertiary/60, 20px padding, optional title row (16/24 title, caption, actions right). */
export function Panel({ title, description, actions, className, children }: PanelProps) {
  const hasTitleRow = Boolean(title || description || actions)
  return (
    <LinearBorderPanel className={clsxm('bg-background-tertiary/60 p-5', className)}>
      {hasTitleRow ? (
        <div className={clsxm('flex items-baseline justify-between gap-3', children ? 'mb-3' : null)}>
          <div className="min-w-0">
            {title ? <h2 className="text-text text-base font-semibold">{title}</h2> : null}
            {description ? <p className="text-text-secondary mt-0.5 text-xs">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </LinearBorderPanel>
  )
}
