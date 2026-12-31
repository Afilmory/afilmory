import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '~/types/photo'

import { OPENING_ORIGINAL_BUDGET, openingOriginalUrl, preferSharpOpening } from './opening-source'

const photo = (id: string, format: string, sizeMb: number) =>
  ({ id, format, size: sizeMb * 1e6, originalUrl: `/o/${id}`, thumbnailUrl: `/t/${id}` }) as unknown as PhotoManifest

describe('openingOriginalUrl', () => {
  it('upgrades to the original when the browser can show it and it fits the budget', () => {
    assert.equal(openingOriginalUrl(photo('a', 'JPG', 14), OPENING_ORIGINAL_BUDGET.desktop), '/o/a')
    assert.equal(openingOriginalUrl(photo('b', 'avif', 3), OPENING_ORIGINAL_BUDGET.mobile), '/o/b')
  })

  it('keeps the thumbnail for formats a browser cannot show, or originals over the budget', () => {
    assert.equal(openingOriginalUrl(photo('c', 'HEIC', 2), OPENING_ORIGINAL_BUDGET.desktop), null)
    assert.equal(openingOriginalUrl(photo('d', 'JPG', 30), OPENING_ORIGINAL_BUDGET.desktop), null)
    assert.equal(openingOriginalUrl(photo('e', 'JPG', 7), OPENING_ORIGINAL_BUDGET.mobile), null)
  })
})

describe('preferSharpOpening', () => {
  it('narrows the pool to photos whose original can be shown sharp, when there are any', () => {
    const pool = [photo('big', 'JPG', 30), photo('ok', 'JPG', 7), photo('heic', 'HEIC', 2)]
    assert.deepEqual(
      preferSharpOpening(pool, OPENING_ORIGINAL_BUDGET.desktop).map(p => p.id),
      ['ok'],
    )
  })

  it('keeps the pool when none qualifies', () => {
    const pool = [photo('big', 'JPG', 30)]
    assert.deepEqual(
      preferSharpOpening(pool, OPENING_ORIGINAL_BUDGET.mobile).map(p => p.id),
      ['big'],
    )
  })
})
