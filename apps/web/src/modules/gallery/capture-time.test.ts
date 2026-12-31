import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import type { PhotoManifest } from '../../types/photo'
import { captureSortKey, getCaptureTime, parseCaptureTime, sortPhotosByCaptureTime } from './capture-time'

const photo = (id: string, original?: string, dateTaken = '2026-12-31T00:00:00Z') =>
  ({
    id,
    dateTaken,
    lastModified: dateTaken,
    exif: original === undefined ? {} : { DateTimeOriginal: original },
  }) as unknown as PhotoManifest

describe('parseCaptureTime', () => {
  it('reads the wall clock of an ISO string and ignores its offset', () => {
    assert.deepEqual(parseCaptureTime('2026-07-26T05:46:18.730+08:00'), {
      year: 2026,
      month: 7,
      day: 26,
      hour: 5,
      minute: 46,
      second: 18,
    })
    assert.deepEqual(parseCaptureTime('2026-07-25T21:46:18Z'), {
      year: 2026,
      month: 7,
      day: 25,
      hour: 21,
      minute: 46,
      second: 18,
    })
  })

  it('reads the EXIF colon format', () => {
    assert.deepEqual(parseCaptureTime('2026:07:26 05:46:18'), {
      year: 2026,
      month: 7,
      day: 26,
      hour: 5,
      minute: 46,
      second: 18,
    })
  })

  it('rejects missing, empty and impossible values', () => {
    assert.equal(parseCaptureTime(undefined), null)
    assert.equal(parseCaptureTime(''), null)
    assert.equal(parseCaptureTime('0000:00:00 00:00:00'), null)
    assert.equal(parseCaptureTime('2026-02-30T10:00:00'), null)
    assert.equal(parseCaptureTime('2026-07-26T25:00:00'), null)
    assert.equal(parseCaptureTime('not a date'), null)
  })
})

describe('getCaptureTime', () => {
  it('uses only exif.DateTimeOriginal, never dateTaken', () => {
    assert.equal(getCaptureTime(photo('a')), null)
    assert.equal(
      getCaptureTime({ id: 'b', dateTaken: '2026-01-01T00:00:00Z', exif: null } as unknown as PhotoManifest),
      null,
    )
    assert.equal(getCaptureTime(photo('c', '2026:07:26 05:46:18'))?.day, 26)
  })
})

describe('captureSortKey', () => {
  it('pads every field', () => {
    assert.equal(captureSortKey(parseCaptureTime('2026:07:06 05:06:08')!), '2026-07-06T05:06:08')
  })
})

describe('sortPhotosByCaptureTime', () => {
  const photos = [
    photo('undated-1'),
    photo('mid', '2026-07-26T05:46:18+08:00'),
    photo('old', '2024:01:12 08:00:00'),
    photo('undated-2', ''),
    photo('new', '2026-07-26T06:00:00-07:00'),
  ]

  it('orders by wall clock, newest first by default, undated last', () => {
    assert.deepEqual(
      sortPhotosByCaptureTime(photos).map(p => p.id),
      ['new', 'mid', 'old', 'undated-1', 'undated-2'],
    )
  })

  it('orders oldest first for asc, undated still last', () => {
    assert.deepEqual(
      sortPhotosByCaptureTime(photos, 'asc').map(p => p.id),
      ['old', 'mid', 'new', 'undated-1', 'undated-2'],
    )
  })
})
