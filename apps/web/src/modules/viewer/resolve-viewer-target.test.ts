import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { resolveViewerTarget, stripFilterParams } from './resolve-viewer-target'

describe('resolveViewerTarget', () => {
  const all = ['a', 'b', 'c']

  it('is found when the photo is in the visible list', () => {
    assert.equal(resolveViewerTarget(['a', 'b'], all, 'b'), 'found')
  })

  it('is filtered-out when the photo exists but the filters hide it', () => {
    assert.equal(resolveViewerTarget(['a'], all, 'c'), 'filtered-out')
  })

  it('is missing when no photo has that id', () => {
    assert.equal(resolveViewerTarget(['a', 'b'], all, 'zzz'), 'missing')
  })

  it('is missing for an empty id', () => {
    assert.equal(resolveViewerTarget(all, all, ''), 'missing')
  })
})

describe('stripFilterParams', () => {
  it('drops every filter key and keeps the rest', () => {
    const out = stripFilterParams(
      '?tags=bird&cameras=X&lenses=L&rating=3&tag_mode=intersection&from=2024-01-01&to=2024-02-01&scale=month',
    )
    assert.equal(out, '?scale=month')
  })

  it('returns an empty string when nothing is left', () => {
    assert.equal(stripFilterParams('?tags=bird'), '')
  })
})
