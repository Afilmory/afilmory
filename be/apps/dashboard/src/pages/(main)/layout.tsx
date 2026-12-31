import { ScrollArea } from '@afilmory/ui'
import { useAtomValue } from 'jotai'
import { useCallback, useState } from 'react'
import { Outlet } from 'react-router'

import { viewportAtom } from '~/atoms/viewport'
import { ShellTopBar } from '~/components/common/ShellTopBar'
import { Sidebar } from '~/components/common/Sidebar'
import { SidebarDrawer } from '~/components/common/SidebarDrawer'
import { PhotoTasksTray } from '~/modules/photos/components/tray/PhotoTasksTray'

Object.entries(import.meta.glob('./**/*.tsx', { eager: false })).forEach(([_, importer]) => {
  importer()
})

export function Component() {
  const { md: isWide } = useAtomValue(viewportAtom)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const openDrawer = useCallback(() => setDrawerOpen(true), [])
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  return (
    <div className="bg-background flex h-screen">
      {isWide ? <Sidebar className="border-fill-tertiary/50 border-r" /> : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {isWide ? null : <ShellTopBar onOpenMenu={openDrawer} />}
        <main className="min-h-0 flex-1 overflow-hidden">
          <ScrollArea rootClassName="h-full" viewportClassName="h-full">
            <div className="max-w-[1120px] px-4 py-4 md:px-10 md:py-7">
              <Outlet />
            </div>
          </ScrollArea>
        </main>
      </div>

      {isWide ? null : <SidebarDrawer open={drawerOpen} onClose={closeDrawer} />}
      <PhotoTasksTray />
    </div>
  )
}
