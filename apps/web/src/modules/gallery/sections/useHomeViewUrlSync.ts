import { useAtom } from 'jotai'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'

import { homeViewAtom } from './atoms'
import { LAYOUT_STORAGE_KEY, parseHomeView, writeHomeView } from './view-state'

const readStoredLayout = () => {
  try {
    return localStorage.getItem(LAYOUT_STORAGE_KEY)
  }
  catch {
    return null
  }
}

/**
 * Keep `?scale=` / `?layout=` and the home view atom in step.
 * The URL wins on navigation (back/forward, shared links); state changes write back with replace.
 * The layout is also remembered on this device.
 */
export const useHomeViewUrlSync = () => {
  const [view, setView] = useAtom(homeViewAtom)
  const [searchParams, setSearchParams] = useSearchParams()
  const skipNextWriteRef = useRef(false)
  const search = searchParams.toString()

  useEffect(() => {
    const fromUrl = parseHomeView(new URLSearchParams(search), readStoredLayout())
    if (fromUrl.scale !== view.scale || fromUrl.layout !== view.layout) {
      skipNextWriteRef.current = true
      setView(fromUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to URL changes only; state changes are written by the effect below
  }, [search])

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, view.layout)
    }
    catch {
      // storage may be unavailable (private mode); the URL still carries the layout
    }
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false
      return
    }
    const current = new URLSearchParams(window.location.search)
    const next = writeHomeView(current, view)
    if (next.toString() !== current.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [view, setSearchParams])
}
