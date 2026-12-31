/**
 * The gallery scrolls in the ScrollArea viewport on desktop and in the document on mobile.
 * These helpers treat both the same way.
 */

const scrollsItself = (element: HTMLElement | null): element is HTMLElement =>
  !!element && element !== document.body && element !== document.documentElement

/** The visible band of the gallery scroller, in client coordinates. */
export const viewportBand = (scrollElement: HTMLElement | null) => {
  if (scrollsItself(scrollElement) && scrollElement.scrollHeight > scrollElement.clientHeight) {
    const rect = scrollElement.getBoundingClientRect()
    return { top: Math.max(0, rect.top), bottom: Math.min(window.innerHeight, rect.bottom) }
  }
  return { top: 0, bottom: window.innerHeight }
}

/** Scroll the gallery by `delta` pixels. */
export const scrollGalleryBy = (scrollElement: HTMLElement | null, delta: number) => {
  if (scrollsItself(scrollElement) && scrollElement.scrollHeight > scrollElement.clientHeight) {
    scrollElement.scrollTop += delta
    return
  }
  window.scrollBy({ top: delta })
}

/** Call `onChange` at most once a frame while the gallery scrolls or the window resizes. */
export const subscribeGalleryScroll = (scrollElement: HTMLElement | null, onChange: () => void) => {
  let frame = 0
  const schedule = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0
      onChange()
    })
  }
  // Capture on the document: scroll events from the ScrollArea viewport, from <body> when it is the mobile
  // scroller, and from the document itself all pass through here (scroll does not bubble).
  const options = { capture: true, passive: true } as const
  document.addEventListener('scroll', schedule, options)
  if (scrollsItself(scrollElement)) {
    scrollElement.addEventListener('scroll', schedule, { passive: true })
  }
  window.addEventListener('resize', schedule)
  return () => {
    document.removeEventListener('scroll', schedule, options)
    if (scrollsItself(scrollElement)) {
      scrollElement.removeEventListener('scroll', schedule)
    }
    window.removeEventListener('resize', schedule)
    cancelAnimationFrame(frame)
  }
}
