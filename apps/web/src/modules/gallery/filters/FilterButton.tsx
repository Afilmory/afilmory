import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useState } from 'react'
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

  return (
    <DropdownMenu open={open} onOpenChange={setOpen} modal={false}>
      <DropdownMenuTrigger asChild>
        <Trigger count={activeCount} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-[20px] p-0">
        <FilterPanelBody />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
