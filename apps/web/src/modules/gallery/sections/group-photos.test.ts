import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '../../../types/photo'
import { groupPhotosByScale } from './group-photos'

const photo = (id: string, original: string | null, model?: string, city?: string): PhotoManifest =>
  ({
    id,
    // The builder always writes a dateTaken (filename date or build time); it must not date a photo.
    dateTaken: '2026-12-31T08:00:00.000Z',
    lastModified: '2026-12-31T08:00:00.000Z',
    exif: { ...(model ? { Model: model } : {}), ...(original ? { DateTimeOriginal: original } : {}) },
    location: city ? { latitude: 0, longitude: 0, city } : null,
  }) as unknown as PhotoManifest

const photos = [
  photo('a', '2026-07-26T05:46:00.730+08:00', 'NIKON Z f', 'Nanjing'),
  photo('b', '2026:07:19 23:13:00', 'NIKON Z f'),
  photo('c', '2026-07-19T22:09:00Z', 'X-T5', 'Shanghai'),
  photo('d', '2025-11-11T00:21:00-08:00', 'REDMI K90'),
  photo('e', null),
]

describe('groupPhotosByScale', () => {
  it('splits by the photo\'s own wall-clock day, keeping input order', () => {
    const sections = groupPhotosByScale(photos, 'day')
    assert.deepEqual(
      sections.map(s => s.key),
      ['2026-07-26', '2026-07-19', '2025-11-11', 'undated'],
    )
    assert.deepEqual(
      sections[1].photos.map(p => p.id),
      ['b', 'c'],
    )
  })

  it('puts a photo without DateTimeOriginal in the undated section, last', () => {
    const sections = groupPhotosByScale([photo('x', null), photo('y', '2026:07:26 05:46:18')], 'day')
    assert.deepEqual(
      sections.map(s => [s.key, s.photos.map(p => p.id)]),
      [
        ['2026-07-26', ['y']],
        ['undated', ['x']],
      ],
    )
  })

  it('splits by month and by year', () => {
    assert.deepEqual(
      groupPhotosByScale(photos, 'month').map(s => s.key),
      ['2026-07', '2025-11', 'undated'],
    )
    assert.deepEqual(
      groupPhotosByScale(photos, 'year').map(s => s.key),
      ['2026', '2025', 'undated'],
    )
  })

  it('summarises camera and place for a section', () => {
    const [july] = groupPhotosByScale(photos, 'month')
    assert.equal(july.count, 3)
    assert.equal(july.camera, 'NIKON Z f')
    assert.equal(july.cameraCount, 2)
    assert.equal(july.place, 'Nanjing')
  })

  it('gives the section start as the local midnight of its wall-clock first day', () => {
    const [day] = groupPhotosByScale(photos, 'day')
    assert.equal(day.start, new Date(2026, 6, 26).getTime())
    const undated = groupPhotosByScale(photos, 'day').at(-1)!
    assert.equal(undated.start, null)
  })

  it('returns no sections for no photos', () => {
    assert.deepEqual(groupPhotosByScale([], 'day'), [])
  })
})
