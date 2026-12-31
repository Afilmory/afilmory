import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '~/types/photo'

import type { GalleryFilters } from './facets'
import { cameraName, EMPTY_FILTERS, facetCounts, lensName, photoMatches } from './facets'

const p = (
  id: string,
  opts: { tags?: string[], make?: string, model?: string, lens?: string, rating?: number, date?: string },
) =>
  ({
    id,
    tags: opts.tags ?? [],
    dateTaken: opts.date ?? '2026-07-26T10:00:00',
    lastModified: '',
    exif: { Make: opts.make, Model: opts.model, LensModel: opts.lens, Rating: opts.rating },
  }) as unknown as PhotoManifest

const photos = [
  p('a', { tags: ['bird'], make: 'NIKON CORPORATION', model: 'NIKON Z f', rating: 5 }),
  p('b', { tags: ['bird', 'swallow'], make: 'NIKON CORPORATION', model: 'NIKON Z f', rating: 3 }),
  p('c', { tags: ['flower'], make: 'FUJIFILM', model: 'X-T5', lens: 'XF35mm', rating: 4, date: '2025-05-10T13:00:00' }),
]

const filters = (patch: Partial<GalleryFilters>): GalleryFilters => ({ ...EMPTY_FILTERS, ...patch })

describe('photoMatches', () => {
  it('matches tags by any or all', () => {
    assert.equal(photoMatches(photos[0], filters({ tags: ['bird', 'swallow'] })), true)
    assert.equal(photoMatches(photos[0], filters({ tags: ['bird', 'swallow'], tagMode: 'intersection' })), false)
  })

  it('matches camera and lens display names, rating and dates', () => {
    assert.equal(photoMatches(photos[2], filters({ cameras: ['FUJIFILM X-T5'], lenses: ['XF35mm'] })), true)
    assert.equal(photoMatches(photos[1], filters({ minRating: 4 })), false)
    assert.equal(photoMatches(photos[2], filters({ dateRange: { from: '2026-01-01', to: null } })), false)
  })

  it('can skip one facet', () => {
    assert.equal(photoMatches(photos[2], filters({ tags: ['bird'] }), 'tags'), true)
  })
})

describe('facetCounts', () => {
  it('counts each option against the other active facets', () => {
    const counts = facetCounts(photos, filters({ cameras: ['NIKON CORPORATION NIKON Z f'] }))
    assert.deepEqual(counts.tags, [
      ['bird', 2],
      ['swallow', 1],
    ])
    // the camera facet ignores its own selection so siblings stay reachable
    assert.deepEqual(counts.cameras, [
      ['NIKON CORPORATION NIKON Z f', 2],
      ['FUJIFILM X-T5', 1],
    ])
    assert.deepEqual(counts.ratings, [
      [1, 2],
      [2, 2],
      [3, 2],
      [4, 1],
      [5, 1],
    ])
  })

  it('names cameras and lenses like the filter does', () => {
    assert.equal(cameraName(photos[0]), 'NIKON CORPORATION NIKON Z f')
    assert.equal(lensName(photos[2]), 'XF35mm')
    assert.equal(lensName(photos[0]), null)
  })
})
