import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { displayCamera, displayLens } from './gear-names'

describe('displayCamera', () => {
  it('drops a make the model already starts with, corporate suffix included', () => {
    assert.equal(displayCamera('NIKON CORPORATION', 'NIKON Z f'), 'NIKON Z f')
    assert.equal(displayCamera('Canon', 'Canon EOS R5'), 'Canon EOS R5')
    assert.equal(displayCamera('OLYMPUS IMAGING CORP.', 'OLYMPUS E-M1'), 'OLYMPUS E-M1')
  })

  it('prefixes the brand when the model lacks it, except Apple', () => {
    assert.equal(displayCamera('FUJIFILM', 'X-T5'), 'FUJIFILM X-T5')
    assert.equal(displayCamera('SONY', 'ILCE-7M3'), 'SONY ILCE-7M3')
    assert.equal(displayCamera('Apple', 'iPhone 15'), 'iPhone 15')
  })

  it('copes with a missing half', () => {
    assert.equal(displayCamera(undefined, 'X-T5'), 'X-T5')
    assert.equal(displayCamera('FUJIFILM', undefined), null)
  })
})

describe('displayLens', () => {
  it('drops a lens make the model repeats, in any case', () => {
    assert.equal(displayLens('FUJIFILM', 'Fujifilm Fujinon XF70-300mm'), 'Fujifilm Fujinon XF70-300mm')
    assert.equal(
      displayLens('Apple', 'iPhone 15 back dual wide camera 6.86mm f/1.6'),
      'iPhone 15 back dual wide camera 6.86mm f/1.6',
    )
  })

  it('keeps a make the model does not carry', () => {
    assert.equal(displayLens('NIKON', 'NIKKOR Z 600mm f/6.3 VR S'), 'NIKON NIKKOR Z 600mm f/6.3 VR S')
    assert.equal(displayLens(undefined, 'E 28-200mm F2.8-5.6 A071'), 'E 28-200mm F2.8-5.6 A071')
    assert.equal(displayLens('SONY', undefined), null)
  })
})
