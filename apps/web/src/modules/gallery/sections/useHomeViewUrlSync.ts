import { useAtom } from 'jotai'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'

import { homeViewAtom } from './atoms'
import { parseHomeView, writeHomeView } from './view-state'

/**
 * Keep `?scale=` and the home view atom in step.
 * The URL wins on navigation (back/forward, shared links); state changes write back with replace.
 */
export const useHomeViewUrlSync = () => {
  const [view, setView] = useAtom(homeViewAtom)
  const [searchParams, setSearchParams] = useSearchParams()
  const skipNextWriteRef = useRef(false)
  const search = searchParams.toString()

  useEffect(() => {
    const fromUrl = parseHomeView(new URLSearchParams(search))
    if (fromUrl.scale !== view.scale) {
      skipNextWriteRef.current = true
      setView(fromUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to URL changes only; state changes are written by the effect below
  }, [search])

  useEffect(() => {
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
