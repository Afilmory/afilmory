import { VIEWER_TRANSITION_TRIGGER_ATTRIBUTE } from './contracts'
import { escapeAttributeValue } from './frame-utils'
import type { ViewerTransitionItem } from './types'

interface ResolveViewerTransitionTriggerElementParams<TItem extends ViewerTransitionItem> {
  cachedTriggerElement?: HTMLElement | null
  currentItem?: TItem
  requireVisibleInViewport?: boolean
  triggerAttribute?: string
  triggerElement?: HTMLElement | null
}

const isConnectedMatchingTriggerElement = <TItem extends ViewerTransitionItem>({
  currentItem,
  element,
  triggerAttribute,
}: {
  currentItem?: TItem
  element: HTMLElement | null | undefined
  triggerAttribute: string
}) => {
  if (!currentItem || !element || !element.isConnected) {
    return false
  }

  return element.getAttribute(triggerAttribute) === currentItem.id
}

const getVisibleViewportArea = (element: HTMLElement): number | null => {
  if (typeof window === 'undefined' || typeof element.getBoundingClientRect !== 'function') {
    return null
  }

  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) {
    return 0
  }

  const visibleWidth = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0))
  const visibleHeight = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0))
  return visibleWidth * visibleHeight
}

const isUsableTriggerElement = (element: HTMLElement, requireVisibleInViewport: boolean) => {
  if (!requireVisibleInViewport) {
    return true
  }

  const visibleArea = getVisibleViewportArea(element)
  return visibleArea === null || visibleArea > 0
}

const queryMatchingTriggerElements = (selector: string): HTMLElement[] => {
  if (typeof document === 'undefined') {
    return []
  }

  if (typeof document.querySelectorAll === 'function') {
    return Array.from(document.querySelectorAll<HTMLElement>(selector))
  }

  const single = typeof document.querySelector === 'function' ? document.querySelector<HTMLElement>(selector) : null
  return single ? [single] : []
}

const pickBestTriggerElement = (elements: HTMLElement[], requireVisibleInViewport: boolean): HTMLElement | null => {
  if (elements.length === 0) {
    return null
  }

  let bestElement: HTMLElement | null = null
  let bestVisibleArea = -1

  for (const element of elements) {
    const visibleArea = getVisibleViewportArea(element)

    if (visibleArea === null) {
      if (!bestElement) {
        bestElement = element
      }
      continue
    }

    if (requireVisibleInViewport && visibleArea <= 0) {
      continue
    }

    if (visibleArea > bestVisibleArea) {
      bestVisibleArea = visibleArea
      bestElement = element
    }
  }

  return bestElement
}

export const resolveViewerTransitionTriggerElement = <TItem extends ViewerTransitionItem>({
  cachedTriggerElement = null,
  currentItem,
  requireVisibleInViewport = false,
  triggerAttribute = VIEWER_TRANSITION_TRIGGER_ATTRIBUTE,
  triggerElement = null,
}: ResolveViewerTransitionTriggerElementParams<TItem>): HTMLElement | null => {
  if (
    triggerElement
    && isConnectedMatchingTriggerElement({
      currentItem,
      element: triggerElement,
      triggerAttribute,
    })
    && isUsableTriggerElement(triggerElement, requireVisibleInViewport)
  ) {
    return triggerElement
  }

  if (currentItem && typeof document !== 'undefined') {
    const selector = `[${triggerAttribute}="${escapeAttributeValue(currentItem.id)}"]`
    const liveCandidates = queryMatchingTriggerElements(selector).filter(element =>
      isConnectedMatchingTriggerElement({
        currentItem,
        element,
        triggerAttribute,
      }))

    const bestLiveTrigger = pickBestTriggerElement(liveCandidates, requireVisibleInViewport)
    if (bestLiveTrigger) {
      return bestLiveTrigger
    }
  }

  if (
    cachedTriggerElement
    && isConnectedMatchingTriggerElement({
      currentItem,
      element: cachedTriggerElement,
      triggerAttribute,
    })
    && isUsableTriggerElement(cachedTriggerElement, requireVisibleInViewport)
  ) {
    return cachedTriggerElement
  }

  return null
}
