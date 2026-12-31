import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { parseHomeView, resolveScale, writeHomeView } from './view-state'

const q = (s: string) => new URLSearchParams(s)

describe('parseHomeView', () => {
  it('defaults to day', () => {
    assert.deepEqual(parseHomeView(q('')), { scale: 'day' })
  })

  it('reads the scale from the URL', () => {
    assert.deepEqual(parseHomeView(q('scale=year')), { scale: 'year' })
    assert.deepEqual(parseHomeView(q('scale=map')), { scale: 'map' })
  })

  it('ignores junk', () => {
    assert.deepEqual(parseHomeView(q('scale=week')), { scale: 'day' })
  })
})

describe('writeHomeView', () => {
  it('omits defaults and keeps unrelated params', () => {
    assert.equal(writeHomeView(q('tags=bird&scale=year'), { scale: 'day' }).toString(), 'tags=bird')
  })

  it('writes non-default values', () => {
    assert.equal(writeHomeView(q(''), { scale: 'month' }).toString(), 'scale=month')
  })
})

describe('resolveScale', () => {
  it('turns map into day when no photo has a location', () => {
    assert.equal(resolveScale('map', false), 'day')
    assert.equal(resolveScale('map', true), 'map')
    assert.equal(resolveScale('year', false), 'year')
  })
})
