import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { parseHomeView, resolveScale, writeHomeView } from './view-state'

const q = (s: string) => new URLSearchParams(s)

describe('parseHomeView', () => {
  it('defaults to day and contact sheet', () => {
    assert.deepEqual(parseHomeView(q(''), null), { scale: 'day', layout: 'sheet' })
  })

  it('reads scale and layout from the URL', () => {
    assert.deepEqual(parseHomeView(q('scale=year&layout=masonry'), null), { scale: 'year', layout: 'masonry' })
    assert.deepEqual(parseHomeView(q('scale=map'), null), { scale: 'map', layout: 'sheet' })
  })

  it('falls back to the stored layout, and ignores junk', () => {
    assert.deepEqual(parseHomeView(q('scale=week&layout=grid'), 'masonry'), { scale: 'day', layout: 'masonry' })
    assert.deepEqual(parseHomeView(q(''), 'nonsense'), { scale: 'day', layout: 'sheet' })
  })

  it('lets the URL layout win over the stored one', () => {
    assert.deepEqual(parseHomeView(q('layout=sheet'), 'masonry'), { scale: 'day', layout: 'sheet' })
  })
})

describe('writeHomeView', () => {
  it('omits defaults and keeps unrelated params', () => {
    assert.equal(writeHomeView(q('tags=bird&scale=year'), { scale: 'day', layout: 'sheet' }).toString(), 'tags=bird')
  })

  it('writes non-default values', () => {
    assert.equal(writeHomeView(q(''), { scale: 'month', layout: 'masonry' }).toString(), 'scale=month&layout=masonry')
  })
})

describe('resolveScale', () => {
  it('turns map into day when no photo has a location', () => {
    assert.equal(resolveScale('map', false), 'day')
    assert.equal(resolveScale('map', true), 'map')
    assert.equal(resolveScale('year', false), 'year')
  })
})
