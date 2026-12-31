import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { hueOf, photoAccentOrNull } from './accent-hue'

describe('photoAccentOrNull', () => {
  it('rejects reds, oranges and yellows (hue 0°–75°), which camera brands own', () => {
    assert.equal(photoAccentOrNull('#d94a3a'), null)
    assert.equal(photoAccentOrNull('#e0a030'), null)
    assert.equal(photoAccentOrNull('#d8d040'), null)
  })

  it('keeps greens, blues and purples', () => {
    assert.equal(photoAccentOrNull('#86c9ae'), '#86c9ae')
    assert.equal(photoAccentOrNull('#4a7bd9'), '#4a7bd9')
    assert.equal(photoAccentOrNull('#a35ad1'), '#a35ad1')
  })

  it('rejects near-grey colours whose hue means nothing, and bad input', () => {
    assert.equal(photoAccentOrNull('#808082'), null)
    assert.equal(photoAccentOrNull(null), null)
    assert.equal(photoAccentOrNull('nope'), null)
  })

  it('computes hue in degrees', () => {
    assert.equal(Math.round(hueOf({ r: 0, g: 0, b: 255 })), 240)
  })
})
