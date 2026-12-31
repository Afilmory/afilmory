import { animate, m, useMotionValue } from 'motion/react'
import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'

import { ViewerSpring } from './spring'
import type { ViewerTransition } from './types'

interface SharedElementTransitionPreviewProps {
  onComplete: () => void
  onReady?: () => void
  renderPlaceholder?: (thumbHash: string) => ReactNode
  transition: ViewerTransition
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export const SharedElementTransitionPreview = ({
  transition,
  onReady,
  onComplete,
  renderPlaceholder,
}: SharedElementTransitionPreviewProps) => {
  const thumbHash = typeof transition.thumbHash === 'string' ? transition.thumbHash : null
  const x = useMotionValue(transition.from.left)
  const y = useMotionValue(transition.from.top)
  const width = useMotionValue(transition.from.width)
  const height = useMotionValue(transition.from.height)
  const borderRadius = useMotionValue(transition.from.borderRadius)
  const rotate = useMotionValue(transition.from.rotate)
  const opacity = useMotionValue(1)
  const hasReadyRef = useRef(false)
  const hasCompletedRef = useRef(false)
  const transformOrigin
    = transition.variant === 'exit'
      ? (transition.from.transformOrigin ?? transition.to.transformOrigin ?? '50% 50%')
      : (transition.to.transformOrigin ?? transition.from.transformOrigin ?? '50% 50%')

  useEffect(() => {
    opacity.set(1)
    hasReadyRef.current = false
    hasCompletedRef.current = false

    let cancelled = false
    let rafA: number | null = null
    let rafB: number | null = null
    const reducedMotion = prefersReducedMotion()

    const spatialTransition = reducedMotion
      ? { duration: 0.01 }
      : {
          ...ViewerSpring.smooth(transition.variant === 'entry' ? 0.38 : 0.34),
          restDelta: 0.5,
          restSpeed: 2,
        }

    const complete = () => {
      if (cancelled || hasCompletedRef.current) {
        return
      }
      hasCompletedRef.current = true
      onComplete()
    }

    const animations = [
      animate(x, transition.to.left, spatialTransition),
      animate(y, transition.to.top, spatialTransition),
      animate(width, transition.to.width, spatialTransition),
      animate(height, transition.to.height, spatialTransition),
      animate(borderRadius, transition.to.borderRadius, spatialTransition),
      animate(rotate, transition.to.rotate, spatialTransition),
    ]

    const finishHandoff = () => {
      if (cancelled || hasReadyRef.current) {
        return
      }
      hasReadyRef.current = true

      if (transition.variant === 'entry') {
        onReady?.()
        if (reducedMotion) {
          complete()
          return
        }
        rafA = window.requestAnimationFrame(() => {
          rafB = window.requestAnimationFrame(() => {
            if (cancelled) {
              return
            }
            const fadeAnimation = animate(opacity, 0, {
              duration: 0.08,
              ease: 'easeOut',
              onComplete: complete,
            })
            animations.push(fadeAnimation)
          })
        })
        return
      }

      complete()
    }

    void Promise.all(animations.map(animation => animation.finished)).then(finishHandoff)

    return () => {
      cancelled = true
      if (rafA !== null) {
        window.cancelAnimationFrame(rafA)
      }
      if (rafB !== null) {
        window.cancelAnimationFrame(rafB)
      }
      animations.forEach(animation => animation.stop())
    }
  }, [
    borderRadius,
    height,
    onReady,
    onComplete,
    opacity,
    rotate,
    transition.to.borderRadius,
    transition.to.height,
    transition.to.left,
    transition.to.rotate,
    transition.to.top,
    transition.to.width,
    transition.variant,
    width,
    x,
    y,
  ])

  return (
    <m.div
      data-viewer-transition-variant={transition.variant}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        zIndex: 60,
        pointerEvents: 'none',
        willChange: 'transform, width, height, border-radius, opacity',
        x,
        y,
        width,
        height,
        borderRadius,
        opacity,
        rotate,
        transformOrigin,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          background: 'black',
        }}
      >
        {thumbHash && renderPlaceholder ? (
          <div style={{ position: 'absolute', inset: 0 }}>{renderPlaceholder(thumbHash)}</div>
        ) : null}
        <img
          src={transition.imageSrc}
          alt=""
          draggable={false}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      </div>
    </m.div>
  )
}
