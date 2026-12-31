import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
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

  if (slots.title && slots.actions) {
    return (
      <>
        {createPortal(<span className="truncate">{title}</span>, slots.title)}
        {actions ? createPortal(<CompactActions>{actions}</CompactActions>, slots.actions) : null}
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
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  )
}

const LABEL_MARK = 'data-compact-label'

/**
 * Top-bar actions: a button with an icon shows only the icon (32px square), and its label becomes its aria-label and
 * tooltip; a button without an icon ("Save") keeps its label. Labels are read from the DOM because actions arrive as
 * plain Buttons, some portalled in later by MainPageLayout.Actions.
 */
function CompactActions({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) {
      return
    }
    const label = () => {
      for (const button of root.querySelectorAll<HTMLElement>('button:has(svg)')) {
        const text = button.textContent?.trim() ?? ''
        const owned = button.hasAttribute(LABEL_MARK)
        if (!text || (!owned && (button.hasAttribute('aria-label') || button.hasAttribute('title')))) {
          continue
        }
        if (button.getAttribute(LABEL_MARK) !== text) {
          button.setAttribute(LABEL_MARK, text)
          button.setAttribute('aria-label', text)
          button.setAttribute('title', text)
        }
      }
    }
    label()
    const observer = new MutationObserver(label)
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={clsxm(
        'flex shrink-0 items-center gap-1.5',
        '[&_button:has(svg)]:size-8 [&_button:has(svg)]:gap-0 [&_button:has(svg)]:px-0 [&_button:has(svg)]:text-[0px]',
        '[&_button:has(svg)_svg]:m-0 [&_button:has(svg)_svg]:size-4',
      )}
    >
      {children}
    </div>
  )
}
