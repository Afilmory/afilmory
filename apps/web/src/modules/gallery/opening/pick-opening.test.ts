import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '~/types/photo'

import { countPlaces, openingPool, pickOpeningPhoto, summarizeSpan } from './pick-opening'

const p = (id: string, rating?: number, aspectRatio = 1.5, original: string | null = '2026-01-01T10:00:00') =>
  ({
    id,
    aspectRatio,
    // The builder always writes a dateTaken (filename date or build time); it must not date a photo.
    dateTaken: '2026-12-31T08:00:00.000Z',
    lastModified: '2026-12-31T08:00:00.000Z',
    exif: { ...(rating ? { Rating: rating } : {}), ...(original ? { DateTimeOriginal: original } : {}) },
  }) as unknown as PhotoManifest

describe('openingPool', () => {
  it('keeps only the top-rated photos', () => {
    const pool = openingPool([p('a', 5), p('b', 3), p('c', 5), p('d')], false)
    assert.deepEqual(
      pool.map(x => x.id),
      ['a', 'c'],
    )
  })

  it('uses every photo when none is rated', () => {
    assert.equal(openingPool([p('a'), p('b')], false).length, 2)
  })

  it('prefers landscape photos when asked, if there are any', () => {
    assert.deepEqual(
      openingPool([p('a', 5, 0.67), p('b', 5, 1.5)], true).map(x => x.id),
      ['b'],
    )
    assert.deepEqual(
      openingPool([p('a', 5, 0.67)], true).map(x => x.id),
      ['a'],
    )
  })
})

describe('pickOpeningPhoto', () => {
  it('picks with the given random source', () => {
    const photos = [p('a', 5), p('b', 5), p('c', 5)]
    assert.equal(pickOpeningPhoto(photos, false, () => 0.99)?.id, 'c')
    assert.equal(pickOpeningPhoto(photos, false, () => 0)?.id, 'a')
  })

  it('returns null for no photos', () => {
    assert.equal(
      pickOpeningPhoto([], false, () => 0.5),
      null,
    )
  })
})

describe('summarizeSpan', () => {
  it('finds the earliest and latest wall-clock capture times', () => {
    const span = summarizeSpan([p('a', 0, 1, '2026-07-26T05:00:00+08:00'), p('b', 0, 1, '2024:01:12 08:00:00')])
    assert.deepEqual(span, {
      start: new Date(2024, 0, 12, 8, 0, 0).getTime(),
      end: new Date(2026, 6, 26, 5, 0, 0).getTime(),
    })
  })

  it('leaves out photos without DateTimeOriginal', () => {
    const span = summarizeSpan([p('a', 0, 1, '2026-07-26T05:00:00'), p('b', 0, 1, null)])
    assert.deepEqual(span, {
      start: new Date(2026, 6, 26, 5, 0, 0).getTime(),
      end: new Date(2026, 6, 26, 5, 0, 0).getTime(),
    })
  })

  it('is null without dates', () => {
    assert.equal(summarizeSpan([]), null)
    assert.equal(summarizeSpan([p('a', 0, 1, null)]), null)
  })
})

describe('countPlaces', () => {
  it('counts cities when known, otherwise nearby coordinates once', () => {
    assert.equal(
      countPlaces([
        { latitude: 32.06, longitude: 118.79, city: 'Nanjing' },
        { latitude: 32.07, longitude: 118.8, city: 'Nanjing' },
        { latitude: 31.23, longitude: 121.47 },
        { latitude: 31.231, longitude: 121.471 },
      ]),
      2,
    )
  })
})
