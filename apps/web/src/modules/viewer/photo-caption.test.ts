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
    assert.deepEqual(caption, { primary: null, params: null })
  })
})
