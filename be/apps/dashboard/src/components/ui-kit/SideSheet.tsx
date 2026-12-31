import { Button } from '@afilmory/ui'
import { clsxm, Spring } from '@afilmory/utils'
import { X } from 'lucide-react'
import { AnimatePresence, m } from 'motion/react'
import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { shouldSheetCloseOnEscape } from './side-sheet-escape'

type SideSheetProps = {
  open: boolean
  onClose: () => void
  /** Left side of the sheet's head row (a title or a status badge); the close button sits right. */
  header?: ReactNode
  footer?: ReactNode
  /** Accessible name of the sheet dialog. */
  ariaLabel?: string
  className?: string
  children?: ReactNode
}

/**
 * 420px sheet sliding in from the right over the content (photo details, import); Escape or the close button
 * dismisses it. Escape is left alone while a Prompt or modal is open above the sheet.
 */
export function SideSheet({ open, onClose, header, footer, ariaLabel, className, children }: SideSheetProps) {
  const { t } = useTranslation()
  const sheetRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return
      }
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')
      if (shouldSheetCloseOnEscape(event, sheetRef.current, dialogs)) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open ? (
        <m.aside
          key="side-sheet"
          ref={sheetRef}
          role="dialog"
          data-side-sheet=""
          aria-label={ariaLabel}
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={Spring.presets.smooth}
          className={clsxm(
            'bg-background-secondary border-border fixed inset-y-0 right-0 z-40 flex w-[420px] max-w-full flex-col border-l',
            'shadow-[-16px_0_32px_rgb(0_0_0/0.35)]',
            className,
          )}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pt-5 pb-3.5">
            <div className="min-w-0 flex-1">{header}</div>
            <Button type="button" variant="ghost" size="xs" aria-label={t('ui-kit.sheet.close')} onClick={onClose}>
              <X className="size-3.5" />
            </Button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pb-5">{children}</div>
          {footer ? <div className="border-separator shrink-0 border-t px-5 py-3.5">{footer}</div> : null}
        </m.aside>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
