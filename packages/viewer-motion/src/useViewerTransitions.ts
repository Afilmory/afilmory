import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { VIEWER_TRANSITION_TRIGGER_ATTRIBUTE } from './contracts'
import {
  computeMediaFrameInStage,
  computeViewerMediaFrame,
  getBorderRadius,
  resolveViewerTransitionImageSrc,
} from './frame-utils'
import { resolveViewerTransitionTriggerElement } from './trigger-utils'
import type {
  AnimationFrameRect,
  UseViewerTransitionsParams,
  UseViewerTransitionsResult,
  ViewerTransition,
  ViewerTransitionState,
  ViewportRectLike,
} from './types'

const toRectSnapshot = (rect: DOMRect | ViewportRectLike | null | undefined): ViewportRectLike | null => {
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return null
  }

  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  }
}

export const useViewerTransitions = <
  TItem extends { id: string, width?: number | null, height?: number | null } & {
    previewSrc?: string | null
    fullSrc?: string | null
    thumbHash?: string | null
  },
>({
  currentDisplaySrc = null,
  currentItem,
  disableEntryTransition = false,
  exitOverrideFrame = null,
  isMobile,
  isOpen,
  onExitComplete,
  layout,
  triggerAttribute = VIEWER_TRANSITION_TRIGGER_ATTRIBUTE,
  triggerElement,
}: UseViewerTransitionsParams<TItem>): UseViewerTransitionsResult => {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const cachedTriggerRef = useRef<HTMLElement | null>(triggerElement)
  const wasOpenRef = useRef(isOpen)
  const viewerBoundsRef = useRef<ViewportRectLike | null>(null)
  const liveStageRectRef = useRef<ViewportRectLike | null>(null)
  const hiddenTriggerRef = useRef<HTMLElement | null>(null)
  const hiddenTriggerPrevVisibilityRef = useRef<string | null>(null)

  const [entryTransition, setEntryTransition] = useState<ViewerTransition | null>(null)
  const [exitTransition, setExitTransition] = useState<ViewerTransition | null>(null)
  const [isViewerContentVisible, setIsViewerContentVisible] = useState(() => isOpen && disableEntryTransition)
  const resolvedTriggerElementForCurrentItem = resolveViewerTransitionTriggerElement({
    cachedTriggerElement: cachedTriggerRef.current,
    currentItem,
    requireVisibleInViewport: !triggerElement,
    triggerAttribute,
    triggerElement,
  })

  const restoreTriggerElementVisibility = useCallback(() => {
    const trigger = hiddenTriggerRef.current
    if (trigger) {
      const prevVisibility = hiddenTriggerPrevVisibilityRef.current
      if (prevVisibility != null) {
        trigger.style.visibility = prevVisibility
      }
      else {
        trigger.style.removeProperty('visibility')
      }
    }
    hiddenTriggerRef.current = null
    hiddenTriggerPrevVisibilityRef.current = null
  }, [])

  const hideTriggerElement = useCallback((element: HTMLElement) => {
    hiddenTriggerRef.current = element
    hiddenTriggerPrevVisibilityRef.current = element.style.visibility || null
    element.style.visibility = 'hidden'
  }, [])

  const resolveTriggerElement = useCallback(
    (options?: { requireVisibleInViewport?: boolean }): HTMLElement | null => {
      const resolvedTriggerElement = resolveViewerTransitionTriggerElement({
        cachedTriggerElement: cachedTriggerRef.current,
        currentItem,
        requireVisibleInViewport: options?.requireVisibleInViewport ?? !triggerElement,
        triggerAttribute,
        triggerElement,
      })

      if (resolvedTriggerElement) {
        cachedTriggerRef.current = resolvedTriggerElement
      }

      return resolvedTriggerElement
    },
    [currentItem, triggerAttribute, triggerElement],
  )

  const computeCurrentMediaFrame = useCallback(
    (item: TItem): AnimationFrameRect => {
      const measuredStageRect = toRectSnapshot(stageRef.current?.getBoundingClientRect()) ?? liveStageRectRef.current
      if (measuredStageRect) {
        liveStageRectRef.current = measuredStageRect
        return computeMediaFrameInStage(item, measuredStageRect, isMobile)
      }

      const viewportRect = toRectSnapshot(containerRef.current?.getBoundingClientRect()) ?? viewerBoundsRef.current
      return computeViewerMediaFrame(item, viewportRect, isMobile, layout)
    },
    [isMobile, layout],
  )

  useEffect(() => {
    if (triggerElement) {
      cachedTriggerRef.current = triggerElement
    }
  }, [triggerElement])

  useEffect(() => {
    return () => {
      restoreTriggerElementVisibility()
    }
  }, [restoreTriggerElementVisibility])

  useEffect(() => {
    if (!isOpen) {
      setEntryTransition(null)
      setIsViewerContentVisible(false)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) {
      return
    }
    resolveTriggerElement()
  }, [isOpen, resolveTriggerElement])

  useLayoutEffect(() => {
    if (!isOpen) {
      return
    }

    const updateBounds = () => {
      const containerRect = toRectSnapshot(containerRef.current?.getBoundingClientRect())
      if (containerRect) {
        viewerBoundsRef.current = containerRect
      }
      const stageRect = toRectSnapshot(stageRef.current?.getBoundingClientRect())
      if (stageRect) {
        liveStageRectRef.current = stageRect
      }
    }

    updateBounds()
    window.addEventListener('resize', updateBounds)

    const stage = stageRef.current
    let resizeObserver: ResizeObserver | null = null
    if (stage && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateBounds)
      resizeObserver.observe(stage)
    }

    return () => {
      window.removeEventListener('resize', updateBounds)
      resizeObserver?.disconnect()
    }
  }, [isOpen, layout])

  useLayoutEffect(() => {
    if (!isOpen || !currentItem) {
      return
    }
    if (entryTransition || isViewerContentVisible) {
      return
    }

    if (disableEntryTransition) {
      setIsViewerContentVisible(true)
      return
    }

    const resolvedTriggerElement = resolveTriggerElement({ requireVisibleInViewport: !triggerElement })

    if (!resolvedTriggerElement) {
      setIsViewerContentVisible(true)
      return
    }

    const fromRect = resolvedTriggerElement.getBoundingClientRect()
    const targetFrame = computeCurrentMediaFrame(currentItem)

    if (!fromRect.width || !fromRect.height || !targetFrame.width || !targetFrame.height) {
      setIsViewerContentVisible(true)
      return
    }

    const imageSrc = resolveViewerTransitionImageSrc(currentItem, currentDisplaySrc, 'entry')

    if (!imageSrc) {
      setIsViewerContentVisible(true)
      return
    }

    hideTriggerElement(resolvedTriggerElement)

    const triggerBorderRadius = getBorderRadius(
      resolvedTriggerElement instanceof HTMLImageElement && resolvedTriggerElement.parentElement
        ? resolvedTriggerElement.parentElement
        : resolvedTriggerElement,
    )

    const transitionState: ViewerTransitionState = {
      itemId: currentItem.id,
      imageSrc,
      thumbHash: currentItem.thumbHash,
      from: {
        left: fromRect.left,
        top: fromRect.top,
        width: fromRect.width,
        height: fromRect.height,
        borderRadius: triggerBorderRadius,
        rotate: 0,
        transformOrigin: '50% 50%',
      },
      to: {
        left: targetFrame.left,
        top: targetFrame.top,
        width: targetFrame.width,
        height: targetFrame.height,
        borderRadius: targetFrame.borderRadius,
        rotate: targetFrame.rotate,
        transformOrigin: targetFrame.transformOrigin,
      },
    }

    setEntryTransition({ ...transitionState, variant: 'entry' })
  }, [
    computeCurrentMediaFrame,
    currentDisplaySrc,
    currentItem,
    disableEntryTransition,
    entryTransition,
    hideTriggerElement,
    isOpen,
    isViewerContentVisible,
    resolveTriggerElement,
    triggerElement,
  ])

  useLayoutEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true
      setExitTransition(null)
      return
    }

    if (!wasOpenRef.current || !currentItem) {
      wasOpenRef.current = false
      restoreTriggerElementVisibility()
      return
    }

    const resolvedTriggerElement = resolveTriggerElement({ requireVisibleInViewport: true })

    if (!resolvedTriggerElement || !resolvedTriggerElement.isConnected) {
      wasOpenRef.current = false
      restoreTriggerElementVisibility()
      liveStageRectRef.current = null
      setExitTransition(null)
      onExitComplete?.()
      return
    }

    const targetRect = resolvedTriggerElement.getBoundingClientRect()
    if (!targetRect.width || !targetRect.height) {
      wasOpenRef.current = false
      restoreTriggerElementVisibility()
      liveStageRectRef.current = null
      setExitTransition(null)
      onExitComplete?.()
      return
    }

    const viewerFrame = exitOverrideFrame ?? computeCurrentMediaFrame(currentItem)

    if (!viewerFrame.width || !viewerFrame.height) {
      wasOpenRef.current = false
      restoreTriggerElementVisibility()
      liveStageRectRef.current = null
      setExitTransition(null)
      onExitComplete?.()
      return
    }

    const borderRadius = getBorderRadius(
      resolvedTriggerElement instanceof HTMLImageElement && resolvedTriggerElement.parentElement
        ? resolvedTriggerElement.parentElement
        : resolvedTriggerElement,
    )

    const imageSrc = resolveViewerTransitionImageSrc(currentItem, currentDisplaySrc, 'exit')

    if (!imageSrc) {
      wasOpenRef.current = false
      restoreTriggerElementVisibility()
      liveStageRectRef.current = null
      setExitTransition(null)
      onExitComplete?.()
      return
    }

    restoreTriggerElementVisibility()
    hideTriggerElement(resolvedTriggerElement)

    const transitionState: ViewerTransitionState = {
      itemId: currentItem.id,
      imageSrc,
      thumbHash: currentItem.thumbHash,
      from: {
        left: viewerFrame.left,
        top: viewerFrame.top,
        width: viewerFrame.width,
        height: viewerFrame.height,
        borderRadius: viewerFrame.borderRadius,
        rotate: viewerFrame.rotate,
        transformOrigin: viewerFrame.transformOrigin,
      },
      to: {
        left: targetRect.left,
        top: targetRect.top,
        width: targetRect.width,
        height: targetRect.height,
        borderRadius,
        rotate: 0,
        transformOrigin: '50% 50%',
      },
    }

    setExitTransition({ ...transitionState, variant: 'exit' })

    wasOpenRef.current = false
  }, [
    computeCurrentMediaFrame,
    currentDisplaySrc,
    currentItem,
    exitOverrideFrame,
    hideTriggerElement,
    isOpen,
    onExitComplete,
    resolveTriggerElement,
    restoreTriggerElementVisibility,
  ])

  const handleEntryTransitionReady = useCallback(() => {
    setIsViewerContentVisible(true)
  }, [])

  const handleEntryTransitionComplete = useCallback(() => {
    setEntryTransition(null)
  }, [])

  const handleExitAnimationComplete = useCallback(() => {
    restoreTriggerElementVisibility()
    liveStageRectRef.current = null
    setExitTransition(null)
    onExitComplete?.()
  }, [onExitComplete, restoreTriggerElementVisibility])

  const isEntryAnimating = Boolean(entryTransition)
  const hasTransitionTrigger = !disableEntryTransition && Boolean(resolvedTriggerElementForCurrentItem)
  const shouldRenderBackdrop = isOpen || Boolean(exitTransition) || Boolean(entryTransition)

  const thumbHash = typeof currentItem?.thumbHash === 'string' ? currentItem.thumbHash : null
  const shouldRenderThumbhash = shouldRenderBackdrop && Boolean(thumbHash)

  return {
    containerRef,
    stageRef,
    entryTransition,
    exitTransition,
    handleEntryTransitionComplete,
    handleEntryTransitionReady,
    handleExitAnimationComplete,
    hasTransitionTrigger,
    isEntryAnimating,
    isViewerContentVisible,
    shouldRenderBackdrop,
    shouldRenderThumbhash,
    thumbHash,
  }
}
