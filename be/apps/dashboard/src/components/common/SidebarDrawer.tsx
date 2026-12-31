import { Spring } from '@afilmory/utils'
import { AnimatePresence, m } from 'motion/react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { Sidebar } from './Sidebar'

type SidebarDrawerProps = {
  open: boolean
  onClose: () => void
}

/** The sidebar as a left drawer over a scrim, for screens under 768px; a link, the scrim or Escape closes it. */
export function SidebarDrawer({ open, onClose }: SidebarDrawerProps) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!open) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  return createPortal(
    <AnimatePresence>
      {open ? (
        <m.div key="sidebar-drawer" className="fixed inset-0 z-50" exit={{ opacity: 1 }}>
          <m.button
            type="button"
            aria-label={t('nav.menu.close')}
            className="absolute inset-0 cursor-default bg-black/55"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={Spring.presets.smooth}
            onClick={onClose}
          />
          <m.div
            role="dialog"
            aria-modal="true"
            className="absolute inset-y-0 left-0"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={Spring.presets.smooth}
          >
            <Sidebar className="bg-background border-fill-tertiary/50 border-r" onNavigate={onClose} />
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
