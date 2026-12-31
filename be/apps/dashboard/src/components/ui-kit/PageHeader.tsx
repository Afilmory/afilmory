import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { useShellTopBarSlotsValue } from '~/components/common/shell-slots'

type PageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}

/** Page title (24/32 semibold), one-line description (14/20 secondary) and right-aligned actions; under 768px the title and actions move into the shell's top bar. */
export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  const slots = useShellTopBarSlotsValue()
  const inTopBar = Boolean(slots.title && slots.actions)
  const actionGroup = actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null

  if (inTopBar && slots.title && slots.actions) {
    return (
      <>
        {createPortal(<span className="truncate">{title}</span>, slots.title)}
        {actionGroup ? createPortal(actionGroup, slots.actions) : null}
        {description ? <p className={clsxm('text-text-secondary mb-4 text-sm', className)}>{description}</p> : null}
      </>
    )
  }

  return (
    <header className={clsxm('mb-5 flex items-start justify-between gap-4', className)}>
      <div className="min-w-0">
        <h1 className="text-text text-2xl font-semibold">{title}</h1>
        {description ? <p className="text-text-secondary mt-1 text-sm">{description}</p> : null}
      </div>
      {actionGroup}
    </header>
  )
}
