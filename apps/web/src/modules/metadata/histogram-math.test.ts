import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { BIN_COUNT, clippedShare, computeBins, peakOf, smoothBins } from './histogram-math'

const pixels = (...rgb: [number, number, number][]) => new Uint8ClampedArray(rgb.flatMap(([r, g, b]) => [r, g, b, 255]))

describe('computeBins', () => {
  it('counts each channel at full 8-bit resolution', () => {
    const bins = computeBins(pixels([0, 128, 255], [0, 128, 255], [10, 20, 30]))
    assert.equal(bins.red.length, BIN_COUNT)
    assert.equal(bins.red[0], 2)
    assert.equal(bins.green[128], 2)
    assert.equal(bins.blue[255], 2)
    assert.equal(bins.total, 3)
  })
})

describe('smoothBins', () => {
  it('spreads a spike to its neighbours and keeps the total', () => {
    const spike = Array.from<number>({ length: 9 }).fill(0)
    spike[4] = 100
    const smooth = smoothBins(spike, 2)
    assert.ok(smooth[3] > 0 && smooth[5] > 0)
    assert.ok(smooth[4] < 100)
    assert.ok(Math.abs(smooth.reduce((a, b) => a + b, 0) - 100) < 1e-6)
  })
})

describe('peakOf', () => {
  it('ignores the clipped end bins so a blown sky does not flatten the curve', () => {
    const a = Array.from<number>({ length: 8 }).fill(1)
    a[7] = 500
    a[3] = 10
    assert.equal(peakOf([a]), 10)
  })
})

describe('clippedShare', () => {
  it('is the share of pixels in the end bin of any channel', () => {
    const bins = computeBins(pixels([0, 0, 0], [255, 10, 10], [100, 100, 100], [100, 100, 100]))
    assert.equal(clippedShare(bins, 'shadows'), 0.25)
    assert.equal(clippedShare(bins, 'highlights'), 0.25)
  })
})
