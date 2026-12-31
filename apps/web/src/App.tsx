import { useEffect } from 'react'
import { Outlet } from 'react-router'

import { useCommandPaletteShortcut } from './hooks/useCommandPaletteShortcut'
import { CommandPalette } from './modules/cmdk/CommandPalette'
import { RootProviders } from './providers/root-providers'

function App() {
  usePrefetchViewerRoute()

  return (
    <RootProviders>
      <div className="overflow-hidden lg:h-svh">
        <Outlet />
        <CommandPaletteContainer />
      </div>
    </RootProviders>
  )
}

/** Delay after `load` before the idle prefetch, so the gallery's first images go first. */
const VIEWER_PREFETCH_DELAY_MS = 5000

/**
 * Warm the photo viewer route (~200 KB gzipped). It must not race the gallery's
 * first thumbnails on a slow link, so it waits for `load` plus a delay and an
 * idle moment, or for the first pointer/key press, whichever comes first. With
 * Save-Data on, only a press triggers it. (navigator.connection.downlink is not
 * used: Chrome reports ~1.4 Mbps on fast links before it has measured.)
 */
const usePrefetchViewerRoute = () => {
  useEffect(() => {
    let done = false
    let idleHandle: number | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    function prefetch() {
      if (done) {
        return
      }
      done = true
      void import('~/pages/(main)/photos/[photoId]/index')
    }
    function scheduleAfterLoad() {
      timer = setTimeout(() => {
        if (typeof requestIdleCallback === 'function') {
          idleHandle = requestIdleCallback(prefetch, { timeout: 4000 })
        }
        else {
          prefetch()
        }
      }, VIEWER_PREFETCH_DELAY_MS)
    }

    window.addEventListener('pointerdown', prefetch)
    window.addEventListener('keydown', prefetch)
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (connection?.saveData !== true) {
      if (document.readyState === 'complete') {
        scheduleAfterLoad()
      }
      else {
        window.addEventListener('load', scheduleAfterLoad, { once: true })
      }
    }
    return () => {
      window.removeEventListener('pointerdown', prefetch)
      window.removeEventListener('keydown', prefetch)
      window.removeEventListener('load', scheduleAfterLoad)
      clearTimeout(timer)
      if (idleHandle !== undefined) {
        cancelIdleCallback(idleHandle)
      }
    }
  }, [])
}

const CommandPaletteContainer = () => {
  const { isOpen, setIsOpen } = useCommandPaletteShortcut()
  return <CommandPalette isOpen={isOpen} onClose={() => setIsOpen(false)} />
}
export default App
