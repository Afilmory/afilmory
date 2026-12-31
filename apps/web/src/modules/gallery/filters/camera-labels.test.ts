import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '../../../types/photo'
import { cameraLabel, cameraModelLabels } from './camera-labels'
import { cameraName } from './facets'

const photo = (Make?: string, Model?: string) =>
  ({ id: `${Make}-${Model}`, exif: { Make, Model } }) as unknown as PhotoManifest

const photos = [photo('NIKON CORPORATION', 'NIKON Z f'), photo('FUJIFILM ', ' X-T5'), photo(undefined, 'Orphan')]

describe('cameraModelLabels', () => {
  it('maps each camera filter value to the model alone', () => {
    const labels = cameraModelLabels(photos)
    assert.equal(labels.get(cameraName(photos[0])!), 'NIKON Z f')
    assert.equal(labels.get(cameraName(photos[1])!), 'X-T5')
    assert.equal(labels.size, 2)
  })

  it('falls back to the filter value for cameras it does not know', () => {
    const labels = cameraModelLabels(photos)
    assert.equal(cameraLabel(labels, 'NIKON CORPORATION NIKON Z f'), 'NIKON Z f')
    assert.equal(cameraLabel(labels, 'Leica M11'), 'Leica M11')
  })
})
