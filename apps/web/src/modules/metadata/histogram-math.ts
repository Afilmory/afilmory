export const BIN_COUNT = 256

export const HISTOGRAM_CHANNELS = ['red', 'green', 'blue', 'luminance'] as const
export type HistogramChannel = (typeof HISTOGRAM_CHANNELS)[number]
export type HistogramBins = Record<HistogramChannel, number[]> & { total: number }

const zeros = () => Array.from<number>({ length: BIN_COUNT }).fill(0)

/** Per-channel counts at full 8-bit resolution from RGBA pixel data. */
export const computeBins = (data: Uint8ClampedArray): HistogramBins => {
  const bins: HistogramBins = { red: zeros(), green: zeros(), blue: zeros(), luminance: zeros(), total: 0 }
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    bins.red[r]++
    bins.green[g]++
    bins.blue[b]++
    bins.luminance[Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b))]++
    bins.total++
  }
  return bins
}

/** Gaussian blur over the bins, so a small sample draws a curve instead of a comb; the total is kept. */
export const smoothBins = (bins: number[], radius = 2): number[] => {
  const sigma = Math.max(radius / 2, 0.5)
  const kernel = Array.from({ length: radius * 2 + 1 }, (_, i) => Math.exp(-((i - radius) ** 2) / (2 * sigma * sigma)))
  const blurred = bins.map((_, index) => {
    let sum = 0
    let weight = 0
    for (let k = -radius; k <= radius; k++) {
      const j = index + k
      if (j >= 0 && j < bins.length) {
        sum += bins[j] * kernel[k + radius]
        weight += kernel[k + radius]
      }
    }
    return weight > 0 ? sum / weight : 0
  })
  const before = bins.reduce((a, b) => a + b, 0)
  const after = blurred.reduce((a, b) => a + b, 0)
  const scale = after > 0 ? before / after : 1
  return blurred.map(value => value * scale)
}

/** Highest bin across the channels, leaving out the two end bins where clipped pixels pile up. */
export const peakOf = (channels: number[][]): number => {
  let peak = 0
  for (const bins of channels) {
    for (let i = 1; i < bins.length - 1; i++) {
      peak = Math.max(peak, bins[i])
    }
  }
  return peak
}

/** Share of pixels sitting in the darkest (shadows) or brightest (highlights) bin of any colour channel. */
export const clippedShare = (bins: HistogramBins, side: 'shadows' | 'highlights'): number => {
  if (bins.total === 0) {
    return 0
  }
  const index = side === 'shadows' ? 0 : BIN_COUNT - 1
  return Math.max(bins.red[index], bins.green[index], bins.blue[index]) / bins.total
}
