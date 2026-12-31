import { clsxm, Spring } from '@afilmory/utils'
import { AnimatePresence, m } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Drawer } from 'vaul'

import { useMobile } from '~/hooks/useMobile'

import { FilterPanelBody } from './FilterPanelBody'
import { useGalleryFilters } from './useGalleryFilters'

const Trigger = ({ count, ...props }: { count: number } & React.ComponentProps<'button'>) => {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      aria-label={t('gallery.filter.title')}
      {...props}
      className={clsxm(
        'relative flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors duration-200',
        count > 0 ? 'bg-fill-secondary text-text' : 'text-text-secondary hover:text-text',
      )}
    >
      <i className="i-mingcute-filter-3-line text-base" aria-hidden="true" />
      <span className="hidden lg:inline">{t('gallery.filter.title')}</span>
      {count > 0 && <span className="text-accent text-xs tabular-nums">{count}</span>}
    </button>
  )
}

const POPPER_LAYER = '[data-radix-popper-content-wrapper]'

const insidePanel = (root: HTMLElement | null, target: EventTarget | null) =>
  target instanceof Node && (!!root?.contains(target) || (target instanceof Element && !!target.closest(POPPER_LAYER)))

/** The top-bar entry to filtering: a popover on desktop, a bottom sheet on phones. */
export const FilterButton = () => {
  const isMobile = useMobile()
  const { activeCount } = useGalleryFilters()
  const [open, setOpen] = useState(false)

  if (isMobile) {
    return (
      <>
        <Trigger count={activeCount} onClick={() => setOpen(true)} />
        <Drawer.Root open={open} onOpenChange={setOpen}>
          <Drawer.Portal>
            <Drawer.Overlay className="fixed inset-0 z-200 bg-black/40" />
            <Drawer.Content className="bg-material-thick border-fill-tertiary fixed inset-x-0 bottom-0 z-200 rounded-t-[28px] border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-2xl">
              <div className="bg-fill-secondary mx-auto mt-2 h-1 w-10 rounded-full" />
              <FilterPanelBody />
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      </>
    )
  }

  return <FilterPopover count={activeCount} />
}

/**
 * Desktop: the panel anchored under its button. Not a menu, so Tab walks the chips and fields in order;
 * Escape or a press outside closes it, and focus returns to the button when closed from the keyboard.
 */
const FilterPopover = ({ count }: { count: number }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) {
      buttonRef.current?.focus()
    }
  }, [])

  useEffect(() => {
    if (!open) {
      return
    }
    const panel = panelRef.current
    const first = panel?.querySelector<HTMLElement>('button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')
    ;(first ?? panel)?.focus({ preventScroll: true })

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close(insidePanel(rootRef.current, document.activeElement))
      }
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (!insidePanel(rootRef.current, event.target)) {
        close(false)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    document.addEventListener('pointerdown', handlePointerDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [open, close])

  return (
    <div
      ref={rootRef}
      className="relative"
      onBlur={(event) => {
        // Tabbing out past the last field closes the panel.
        if (open && event.relatedTarget && !insidePanel(rootRef.current, event.relatedTarget)) {
          close(false)
        }
      }}
    >
      <Trigger
        ref={buttonRef}
        count={count}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => (open ? close(false) : setOpen(true))}
      />
      <AnimatePresence>
        {open && (
          <m.div
            ref={panelRef}
            id={panelId}
            role="dialog"
            aria-label={t('gallery.filter.title')}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={Spring.presets.snappy}
            style={{ transformOrigin: 'top right' }}
            className="bg-material-thick border-fill-tertiary text-text absolute top-full right-0 mt-2 overflow-hidden rounded-[20px] border shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur-2xl outline-none"
          >
            <FilterPanelBody />
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
