import { useCallback, useEffect, useState } from 'react'

const INFO_PANEL_STORAGE_KEY = 'afilmory:viewer-info-open'

const readStoredInfoPanelOpen = (): boolean => {
  try {
    return localStorage.getItem(INFO_PANEL_STORAGE_KEY) === 'true'
  }
  catch {
    return false
  }
}

/** Desktop info panel: closed until the viewer opens it once, then remembered on this device. */
export const useDesktopInfoPanel = () => {
  const [isOpen, setIsOpen] = useState(readStoredInfoPanelOpen)

  useEffect(() => {
    try {
      localStorage.setItem(INFO_PANEL_STORAGE_KEY, String(isOpen))
    }
    catch {
      // Storage can be unavailable (private mode, quota); the choice then lasts for this session only.
    }
  }, [isOpen])

  const open = useCallback(() => setIsOpen(true), [])
  const close = useCallback(() => setIsOpen(false), [])
  const toggle = useCallback(() => setIsOpen(value => !value), [])

  return { isOpen, open, close, toggle }
}
