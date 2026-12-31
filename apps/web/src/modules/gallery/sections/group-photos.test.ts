import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '~/types/photo'

import { groupPhotosByScale } from './group-photos'

const photo = (id: string, dateTaken: string | null, model?: string, city?: string): PhotoManifest =>
  ({
    id,
    dateTaken,
    lastModified: dateTaken ? '' : 'not a date',
    exif: model ? { Model: model } : null,
    location: city ? { latitude: 0, longitude: 0, city } : null,
  }) as unknown as PhotoManifest

// Local-time ISO strings so the test does not depend on the machine's zone.
const photos = [
  photo('a', '2026-07-26T05:46:00', 'NIKON Z f', 'Nanjing'),
  photo('b', '2026-07-19T23:13:00', 'NIKON Z f'),
  photo('c', '2026-07-19T22:09:00', 'X-T5', 'Shanghai'),
  photo('d', '2025-11-11T00:21:00', 'REDMI K90'),
  photo('e', null),
]

describe('groupPhotosByScale', () => {
  it('splits by local calendar day, keeping input order', () => {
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

  it('gives the section start as the local midnight of its first day', () => {
    const [day] = groupPhotosByScale(photos, 'day')
    assert.equal(day.start, new Date(2026, 6, 26).getTime())
    const undated = groupPhotosByScale(photos, 'day').at(-1)!
    assert.equal(undated.start, null)
  })

  it('returns no sections for no photos', () => {
    assert.deepEqual(groupPhotosByScale([], 'day'), [])
  })
})
