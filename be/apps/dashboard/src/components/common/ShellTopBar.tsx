import { Menu } from 'lucide-react'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

import { useSetShellTopBarSlots } from './shell-slots'

/** 52px bar shown under 768px: menu button, then the page title and actions that PageHeader portals in. */
export function ShellTopBar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { t } = useTranslation()
  const setSlots = useSetShellTopBarSlots()
  const assignTitle = useCallback(
    (node: HTMLDivElement | null) => setSlots(prev => ({ ...prev, title: node })),
    [setSlots],
  )
  const assignActions = useCallback(
    (node: HTMLDivElement | null) => setSlots(prev => ({ ...prev, actions: node })),
    [setSlots],
  )

  return (
    <div className="border-separator flex h-13 shrink-0 items-center gap-2.5 border-b px-3.5">
      <button
        type="button"
        aria-label={t('nav.menu.open')}
        onClick={onOpenMenu}
        className="text-text hover:bg-fill/30 -ml-1.5 grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <Menu className="size-[18px]" />
      </button>
      <div ref={assignTitle} className="text-text flex min-w-0 flex-1 text-sm font-semibold" />
      <div ref={assignActions} className="flex min-w-0 shrink items-center gap-2 overflow-x-auto" />
    </div>
  )
}
