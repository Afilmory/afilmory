import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '../../types/photo'
import { searchPhotoResults } from './search-photos'

const photo = (id: string, exif: { Make?: string, Model?: string, LensModel?: string }, tags: string[] = []) =>
  ({ id, title: id.toUpperCase(), description: '', tags, location: null, exif }) as unknown as PhotoManifest

const photos = [
  photo('dsc-7132', { Make: 'NIKON CORPORATION', Model: 'NIKON Z f', LensModel: 'NIKKOR Z 600mm f/6.3 VR S' }, [
    'bird',
  ]),
  photo('dscf-0001', { Make: 'FUJIFILM', Model: 'X-T5', LensModel: 'XC35mmF2' }),
  photo('dsc-0420', { Make: 'SONY', Model: 'ILCE-7M3', LensModel: 'E 28-200mm F2.8-5.6 A071' }),
]

describe('searchPhotoResults', () => {
  it('returns photos whose camera make matches', () => {
    assert.deepEqual(
      searchPhotoResults(photos, 'fujifilm').map(p => p.id),
      ['dscf-0001'],
    )
    assert.deepEqual(
      searchPhotoResults(photos, 'sony').map(p => p.id),
      ['dsc-0420'],
    )
  })

  it('returns photos whose camera model or lens matches', () => {
    assert.deepEqual(
      searchPhotoResults(photos, 'z f').map(p => p.id),
      ['dsc-7132'],
    )
    assert.deepEqual(
      searchPhotoResults(photos, 'xc35').map(p => p.id),
      ['dscf-0001'],
    )
  })

  it('still matches titles and tags', () => {
    assert.deepEqual(
      searchPhotoResults(photos, 'bird').map(p => p.id),
      ['dsc-7132'],
    )
    assert.deepEqual(
      searchPhotoResults(photos, '').map(p => p.id),
      [],
    )
  })
})
