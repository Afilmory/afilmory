import type { Buffer } from 'node:buffer'
import { readFileSync } from 'node:fs'

import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'

import { convertHeicToJpeg } from './processor'

vi.mock('../photo/logger-adapter.js', () => {
  const silent = { info: () => {}, success: () => {}, warn: () => {}, error: () => {} }
  return { getGlobalLoggers: () => ({ image: silent }) }
})

// 64×64 of Display P3 (200, 60, 60), encoded by macOS `sips` with the Display P3 profile attached.
const displayP3Heic = readFileSync(new URL('__fixtures__/display-p3-patch.heic', import.meta.url))
// The same colour converted to sRGB by Sharp's colour management.
const expectedSrgb = [217, 42, 52]

async function centrePixel(jpeg: Buffer): Promise<number[]> {
  const { data, info } = await sharp(jpeg).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const offset = (Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * info.channels
  return [data[offset], data[offset + 1], data[offset + 2]]
}

describe('convertHeicToJpeg', () => {
  it('converts a Display P3 photo to sRGB instead of reading its values as sRGB', async () => {
    const pixel = await centrePixel(await convertHeicToJpeg(displayP3Heic))

    pixel.forEach((channel, index) => expect(Math.abs(channel - expectedSrgb[index])).toBeLessThanOrEqual(3))
  })

  it('keeps the dimensions', async () => {
    const metadata = await sharp(await convertHeicToJpeg(displayP3Heic)).metadata()

    expect([metadata.width, metadata.height, metadata.format]).toEqual([64, 64, 'jpeg'])
  })
})
