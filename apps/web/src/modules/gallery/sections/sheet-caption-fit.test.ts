import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { sheetCaptionFit } from './sheet-caption-fit'

describe('sheetCaptionFit', () => {
  it('shows nothing on a dense cell, such as the year sheet', () => {
    assert.deepEqual(sheetCaptionFit(110, 80), { title: false, params: false })
    assert.deepEqual(sheetCaptionFit(160, 120), { title: false, params: false })
  })

  it('shows the exposure line before the title', () => {
    assert.deepEqual(sheetCaptionFit(200, 140), { title: false, params: true })
  })

  it('shows both on a large cell', () => {
    assert.deepEqual(sheetCaptionFit(320, 240), { title: true, params: true })
  })

  it('keeps the title on a narrow tall portrait where the exposure line would not fit', () => {
    assert.deepEqual(sheetCaptionFit(130, 240), { title: true, params: false })
  })
})
