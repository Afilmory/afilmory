import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { contrastOn, hueOf, liftForText, photoAccentOrNull, photoTextAccentOrNull } from './accent-hue'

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

const BG = '#1c1c1e'

describe('liftForText', () => {
  it('lifts a dim accent toward white until it reaches 4.5:1 on the dark background', () => {
    assert.ok(contrastOn('#4a7bd9', BG) < 4.5)
    const lifted = liftForText('#4a7bd9')
    assert.ok(contrastOn(lifted, BG) >= 4.5, lifted)
    assert.notEqual(lifted, '#4a7bd9')
  })

  it('keeps an accent that already reads', () => {
    assert.equal(liftForText('#86c9ae'), '#86c9ae')
  })

  it('lifts even a near-black accent', () => {
    assert.ok(contrastOn(liftForText('#102040'), BG) >= 4.5)
  })
})

describe('photoTextAccentOrNull', () => {
  it('gates by hue first, then lifts for contrast', () => {
    assert.equal(photoTextAccentOrNull('#d94a3a'), null)
    assert.equal(photoTextAccentOrNull(null), null)
    const accent = photoTextAccentOrNull('#a35ad1')
    assert.ok(accent && contrastOn(accent, BG) >= 4.5, String(accent))
  })
})
