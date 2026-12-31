import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '../../types/photo'
import { formatPhotoCaption } from './photo-caption'

type ExifOverrides = Partial<NonNullable<PhotoManifest['exif']>> | null

const makePhoto = (overrides: Partial<PhotoManifest> = {}, exif: ExifOverrides = {}): PhotoManifest =>
  ({
    id: 'p1',
    title: 'p1',
    dateTaken: '2026-07-25T21:46:18.730Z',
    tags: [],
    description: '',
    location: null,
    ...overrides,
    exif:
      exif === null
        ? null
        : {
            Model: 'NIKON Z f',
            FocalLength: '600.0 mm',
            FocalLengthIn35mmFormat: '600 mm',
            FNumber: 6.3,
            ExposureTime: '1/250',
            ISO: 1400,
            DateTimeOriginal: '2026-07-26T05:46:18.730+08:00',
            ...exif,
          },
  }) as PhotoManifest

describe('formatPhotoCaption', () => {
  it('formats the capture date on the photo\'s own calendar day, place and camera', () => {
    const caption = formatPhotoCaption(
      makePhoto({ location: { latitude: 1, longitude: 2, city: 'Shanghai', locationName: 'Bund' } }),
      'en',
    )
    assert.equal(caption.primary, 'July 26, 2026 · Shanghai · NIKON Z f')
    assert.equal(caption.params, '600mm  f/6.3  1/250s  ISO 1400')
  })

  it('uses the locale of the viewer and maps jp to ja', () => {
    assert.equal(formatPhotoCaption(makePhoto(), 'zh-CN').primary, '2026年7月26日 · NIKON Z f')
    assert.equal(formatPhotoCaption(makePhoto(), 'jp').primary, '2026年7月26日 · NIKON Z f')
  })

  it('falls back to locationName when there is no city', () => {
    const caption = formatPhotoCaption(
      makePhoto({ location: { latitude: 1, longitude: 2, locationName: 'Yosemite Valley' } }),
      'en',
    )
    assert.equal(caption.primary, 'July 26, 2026 · Yosemite Valley · NIKON Z f')
  })

  it('skips missing parameters and formats long exposures and numeric shutter values', () => {
    const caption = formatPhotoCaption(
      makePhoto({}, { FocalLength: undefined, FNumber: 8, ExposureTime: 2, ISO: undefined }),
      'en',
    )
    assert.equal(caption.params, '600mm  f/8  2s')
    assert.equal(
      formatPhotoCaption(makePhoto({}, { ExposureTime: 0.004 }), 'en').params,
      '600mm  f/6.3  1/250s  ISO 1400',
    )
    assert.equal(
      formatPhotoCaption(makePhoto({}, { FocalLength: '6.86 mm' }), 'en').params,
      '6.9mm  f/6.3  1/250s  ISO 1400',
    )
  })

  it('reads the EXIF colon format on its own calendar day', () => {
    assert.equal(
      formatPhotoCaption(makePhoto({}, { DateTimeOriginal: '2026:07:26 00:10:00' }), 'en').primary,
      'July 26, 2026 · NIKON Z f',
    )
  })

  it('shows no date when EXIF has no capture time, even with a dateTaken', () => {
    const caption = formatPhotoCaption(
      makePhoto({ dateTaken: '2024-01-15T12:00:00.000Z' }, { DateTimeOriginal: undefined }),
      'en',
    )
    assert.equal(caption.primary, 'NIKON Z f')
  })

  it('returns nulls when there is nothing to say', () => {
    const caption = formatPhotoCaption(makePhoto({ dateTaken: '' }, null), 'en')
    assert.deepEqual(caption, { title: null, primary: null, params: null })
  })
})

describe('formatPhotoCaption title', () => {
  it('uses a real title as it is', () => {
    assert.equal(formatPhotoCaption(makePhoto({ id: 'DSC_7132', title: 'Morning robin' }), 'en').title, 'Morning robin')
  })

  it('replaces a file-name title with the first region name, then the first tag', () => {
    const regions = [{ name: '旅鸫', type: 'Object' }] as unknown as PhotoManifest['regions']
    assert.equal(
      formatPhotoCaption(makePhoto({ id: 'DSC_7132', title: 'DSC 7132', regions, tags: ['bird'] }), 'en').title,
      '旅鸫',
    )
    assert.equal(
      formatPhotoCaption(makePhoto({ id: 'DSCF0842', title: 'DSCF0842', tags: ['street'] }), 'en').title,
      'street',
    )
    assert.equal(
      formatPhotoCaption(makePhoto({ id: 'IMG_20251111_002156', title: 'IMG 20251111 002156' }), 'en').title,
      null,
    )
  })

  it('treats camera-style names as file names even when they differ from the id', () => {
    assert.equal(formatPhotoCaption(makePhoto({ id: 'a1', title: 'IMG_5469', tags: ['tea'] }), 'en').title, 'tea')
    assert.equal(formatPhotoCaption(makePhoto({ id: 'a2', title: 'PXL_20240101_123456789' }), 'en').title, null)
  })
})
