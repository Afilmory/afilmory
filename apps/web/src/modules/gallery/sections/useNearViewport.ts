import { useScrollViewElement } from '@afilmory/ui'
import { useEffect, useState } from 'react'

/** True while the element is within a screen or two of the visible area of the gallery scroller. */
export const useNearViewport = (element: HTMLElement | null, margin = 1500) => {
  const scrollElement = useScrollViewElement()
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (!element) {
      return
    }
    const root = !scrollElement || scrollElement === document.body ? null : scrollElement
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (entry) {
          setNear(entry.isIntersecting)
        }
      },
      { root, rootMargin: `${margin}px 0px` },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, scrollElement, margin])

  return near
}
