import { cx } from '@afilmory/utils'
import clsx from 'clsx'
import type { FC } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clippedShare, computeBins, peakOf, smoothBins } from './histogram-math'

type Curves = Record<'red' | 'green' | 'blue' | 'luminance', number[]>

interface HistogramData {
  curves: Curves
  clipped: { shadows: boolean, highlights: boolean }
}

// A clipped end only lights its marker when at least this share of pixels sits there.
const CLIP_THRESHOLD = 0.005

// Apple's dark-mode system red, green and blue: the channels are semantic, not chrome.
const CHANNEL_RGB = { red: '255, 69, 58', green: '48, 209, 88', blue: '10, 132, 255' } as const

const toHistogramData = (data: Uint8ClampedArray): HistogramData => {
  const bins = computeBins(data)
  return {
    curves: {
      red: smoothBins(bins.red),
      green: smoothBins(bins.green),
      blue: smoothBins(bins.blue),
      luminance: smoothBins(bins.luminance),
    },
    clipped: {
      shadows: clippedShare(bins, 'shadows') >= CLIP_THRESHOLD,
      highlights: clippedShare(bins, 'highlights') >= CLIP_THRESHOLD,
    },
  }
}

const createRenderer = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return null
  }

  const { width, height } = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.scale(dpr, dpr)

  const top = 6
  const plot = height - top

  const fills = Object.fromEntries(
    (Object.keys(CHANNEL_RGB) as (keyof typeof CHANNEL_RGB)[]).map((channel) => {
      const gradient = ctx.createLinearGradient(0, top, 0, height)
      gradient.addColorStop(0, `rgba(${CHANNEL_RGB[channel]}, 0.55)`)
      gradient.addColorStop(1, `rgba(${CHANNEL_RGB[channel]}, 0.08)`)
      return [channel, gradient]
    }),
  ) as Record<keyof typeof CHANNEL_RGB, CanvasGradient>

  const trace = (values: number[], peak: number) => {
    const last = values.length - 1
    ctx.beginPath()
    ctx.moveTo(0, height)
    for (const [i, value] of values.entries()) {
      ctx.lineTo((i / last) * width, height - Math.min(1, value / peak) * plot)
    }
    ctx.lineTo(width, height)
    ctx.closePath()
  }

  // A clipped end glows along its edge; nothing is drawn when the end is clean.
  const clipBand = (side: 'left' | 'right') => {
    const x = side === 'left' ? 0 : width - 10
    const gradient = ctx.createLinearGradient(side === 'left' ? 0 : width, 0, side === 'left' ? 10 : width - 10, 0)
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.45)')
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(x, 0, 10, height)
  }

  return ({ curves, clipped }: HistogramData) => {
    ctx.clearRect(0, 0, width, height)

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)'
    ctx.lineWidth = 1
    for (const fraction of [0.25, 0.5, 0.75]) {
      const x = Math.round(width * fraction) + 0.5
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
      ctx.stroke()
    }

    const peak = peakOf([curves.red, curves.green, curves.blue, curves.luminance])
    if (peak > 0) {
      trace(curves.luminance, peak)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
      ctx.fill()

      ctx.globalCompositeOperation = 'lighter'
      for (const channel of ['red', 'green', 'blue'] as const) {
        trace(curves[channel], peak)
        ctx.fillStyle = fills[channel]
        ctx.fill()
        ctx.strokeStyle = `rgba(${CHANNEL_RGB[channel]}, 0.85)`
        ctx.lineWidth = 1
        ctx.stroke()
      }
      ctx.globalCompositeOperation = 'source-over'
    }

    if (clipped.shadows) {
      clipBand('left')
    }
    if (clipped.highlights) {
      clipBand('right')
    }
  }
}

export const HistogramChart: FC<{
  thumbnailUrl: string
  className?: string
}> = ({ thumbnailUrl, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const previousHistogramRef = useRef<HistogramData | null>(null)
  const animationRef = useRef<number | null>(null)
  const [histogram, setHistogram] = useState<HistogramData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const { t } = useTranslation()

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)

    const img = new Image()
    img.crossOrigin = 'Anonymous'
    img.src = thumbnailUrl

    img.onload = () => {
      if (cancelled) {
        return
      }

      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) {
        setError(true)
        setLoading(false)
        return
      }

      const maxSize = 300
      const scale = Math.min(1, maxSize / img.naturalWidth, maxSize / img.naturalHeight)
      const scaledWidth = Math.max(1, Math.floor(img.naturalWidth * scale))
      const scaledHeight = Math.max(1, Math.floor(img.naturalHeight * scale))

      canvas.width = scaledWidth
      canvas.height = scaledHeight
      ctx.drawImage(img, 0, 0, scaledWidth, scaledHeight)

      try {
        const imageData = ctx.getImageData(0, 0, scaledWidth, scaledHeight)
        setHistogram(toHistogramData(imageData.data))
      }
      catch (e) {
        console.error('Error calculating histogram:', e)
        setError(true)
      }
      finally {
        setLoading(false)
      }
    }

    img.onerror = () => {
      if (cancelled) {
        return
      }
      setError(true)
      setLoading(false)
    }

    return () => {
      cancelled = true
      img.onload = null
      img.onerror = null
    }
  }, [thumbnailUrl])

  useEffect(() => {
    if (!histogram || !canvasRef.current) {
      return
    }

    const draw = createRenderer(canvasRef.current)
    if (!draw) {
      return
    }

    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current)
      animationRef.current = null
    }

    const prev = previousHistogramRef.current
    if (!prev) {
      draw(histogram)
      previousHistogramRef.current = histogram
      return
    }

    const startAt = performance.now()
    const frequency = 8
    const damping = 7
    const restDelta = 0.001
    const maxMs = 1200

    // analytic step response of an underdamped second-order system,
    // clamped to [0, 1] to avoid overshoot drawing artifacts
    const springProgress = (tSec: number) => {
      const exp = Math.exp(-damping * tSec)
      const value = 1 - exp * (Math.cos(frequency * tSec) + (damping / frequency) * Math.sin(frequency * tSec))
      return Math.max(0, Math.min(1, value))
    }

    const lerpArray = (from: number[], to: number[], p: number) => from.map((v, i) => v + (to[i] - v) * p)

    const frame = (now: number) => {
      const elapsedMs = now - startAt
      const eased = springProgress(elapsedMs / 1000)

      draw({
        curves: {
          red: lerpArray(prev.curves.red, histogram.curves.red, eased),
          green: lerpArray(prev.curves.green, histogram.curves.green, eased),
          blue: lerpArray(prev.curves.blue, histogram.curves.blue, eased),
          luminance: lerpArray(prev.curves.luminance, histogram.curves.luminance, eased),
        },
        clipped: histogram.clipped,
      })

      const done = Math.abs(1 - eased) < restDelta || elapsedMs >= maxMs
      if (!done) {
        animationRef.current = requestAnimationFrame(frame)
      }
      else {
        previousHistogramRef.current = histogram
        animationRef.current = null
      }
    }

    animationRef.current = requestAnimationFrame(frame)

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
    }
  }, [histogram])

  return (
    <div className={cx('relative h-24 w-full overflow-hidden rounded-lg bg-black/25', className)}>
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center">
          <div className="i-mingcute-loading-3-line animate-spin text-xl" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-center">
            <div className="text-text-secondary text-xs">{t('photo.error.loading')}</div>
          </div>
        </div>
      )}
      {histogram && (
        <canvas
          ref={canvasRef}
          className={clsx('block h-full w-full transition-opacity duration-200', loading && 'opacity-30')}
        />
      )}
    </div>
  )
}
