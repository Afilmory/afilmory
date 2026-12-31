import { clsxm, Spring } from '@afilmory/utils'
import * as Popover from '@radix-ui/react-popover'
import { AnimatePresence, m } from 'motion/react'
import type { ReactElement } from 'react'
import { useRef } from 'react'

import type { CalendarProps } from './Calendar'
import { Calendar } from './Calendar'

export interface CalendarPopoverProps extends CalendarProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  anchor: ReactElement
  onInteractOutside?: (event: Event) => void
  onCloseAutoFocus?: (event: Event) => void
  contentClassName?: string
}

export const CalendarPopover = ({
  open,
  onOpenChange,
  anchor,
  onInteractOutside,
  onCloseAutoFocus,
  contentClassName,
  className,
  ...calendarProps
}: CalendarPopoverProps) => {
  const contentRef = useRef<HTMLDivElement>(null)

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Anchor asChild>{anchor}</Popover.Anchor>
      <AnimatePresence>
        {open && (
          <Popover.Portal forceMount>
            <Popover.Content
              forceMount
              asChild
              side="bottom"
              align="start"
              sideOffset={8}
              collisionPadding={12}
              onOpenAutoFocus={(event) => {
                event.preventDefault()
                contentRef.current
                  ?.querySelector<HTMLElement>('[data-iso][tabindex="0"]')
                  ?.focus({ preventScroll: true })
              }}
              onEscapeKeyDown={event => event.stopPropagation()}
              onInteractOutside={onInteractOutside}
              onCloseAutoFocus={onCloseAutoFocus}
            >
              <m.div
                ref={contentRef}
                initial={{ opacity: 0, scale: 0.96, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98, y: -4 }}
                transition={Spring.presets.snappy}
                style={{ transformOrigin: 'var(--radix-popover-content-transform-origin)' }}
                className={clsxm(
                  'bg-material-thick border-fill-tertiary text-text w-[300px] rounded-2xl border p-3 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-2xl outline-none',
                  contentClassName,
                )}
              >
                <Calendar {...calendarProps} className={className} />
              </m.div>
            </Popover.Content>
          </Popover.Portal>
        )}
      </AnimatePresence>
    </Popover.Root>
  )
}
