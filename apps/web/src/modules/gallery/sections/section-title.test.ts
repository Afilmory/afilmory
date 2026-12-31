import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { formatSectionDate, toIntlLocale } from './section-title'

const now = new Date(2026, 11, 31)

describe('formatSectionDate', () => {
  it('drops the year for days in the current year', () => {
    assert.equal(formatSectionDate({ scale: 'day', start: new Date(2026, 6, 26).getTime() }, 'en', now), 'Sun, July 26')
  })

  it('keeps the year for days in other years', () => {
    assert.equal(
      formatSectionDate({ scale: 'day', start: new Date(2025, 10, 11).getTime() }, 'en', now),
      'Tue, November 11, 2025',
    )
  })

  it('formats months and years', () => {
    assert.equal(
      formatSectionDate({ scale: 'month', start: new Date(2026, 6, 1).getTime() }, 'zh-CN', now),
      '2026年7月',
    )
    assert.equal(formatSectionDate({ scale: 'year', start: new Date(2026, 0, 1).getTime() }, 'en', now), '2026')
  })

  it('has no date for undated sections', () => {
    assert.equal(formatSectionDate({ scale: 'day', start: null }, 'en', now), null)
  })

  it('maps the jp language code', () => {
    assert.equal(toIntlLocale('jp'), 'ja')
  })
})
