import { describe, expect, it } from 'vitest'

import type { SearchCandidate } from './manifest-search'
import { selectSearchPage } from './manifest-search'

function photo(id: string, fields: Partial<Omit<SearchCandidate, 'id'>> = {}): SearchCandidate {
  return { id, tags: [], dateTaken: '2026-01-01T00:00:00.000Z', lastModified: null, exif: null, ...fields }
}

const library: SearchCandidate[] = [
  photo('a', {
    dateTaken: '2026-03-01T10:00:00.000Z',
    tags: ['trip', 'sea'],
    exif: { Make: 'FUJIFILM', Model: 'X100V', LensModel: 'Fixed', Rating: 5 },
  }),
  photo('b', {
    dateTaken: '2026-02-01T10:00:00.000Z',
    tags: ['trip'],
    exif: { Make: ' Sony ', Model: 'A7C', LensMake: 'Sony', LensModel: 'FE 35mm', Rating: 3 },
  }),
  photo('c', {
    dateTaken: '2026-01-01T10:00:00.000Z',
    tags: null,
    exif: { Make: 'Sony', Model: 'A7C', LensModel: 'FE 35mm' },
  }),
  photo('d', { dateTaken: 'not a date', lastModified: '2025-12-31T10:00:00.000Z', tags: ['sea'] }),
]

const ids = (query: Parameters<typeof selectSearchPage>[1]) => selectSearchPage(library, query).ids

describe('selectSearchPage', () => {
  it('orders newest first, puts unparseable dates last and pages through them', () => {
    expect(ids({})).toEqual(['a', 'b', 'c', 'd'])
    expect(ids({ sort: 'asc' })).toEqual(['d', 'c', 'b', 'a'])
    expect(selectSearchPage(library, { offset: 1, limit: 2 })).toEqual({ ids: ['b', 'c'], total: 4 })
  })

  it('breaks ties by photo id so pages never overlap', () => {
    const tied = ['z', 'x', 'y'].map(id => photo(id))
    expect(selectSearchPage(tied, {}).ids).toEqual(['x', 'y', 'z'])
  })

  it('matches any tag by default and every tag in intersection mode', () => {
    expect(ids({ tags: ['trip', 'sea'] })).toEqual(['a', 'b', 'd'])
    expect(ids({ tags: ['trip', 'sea'], tagMode: 'intersection' })).toEqual(['a'])
  })

  it('filters by camera and by lens, trimming make and model', () => {
    expect(ids({ cameras: ['Sony A7C'] })).toEqual(['b', 'c'])
    expect(ids({ lenses: ['Sony FE 35mm'] })).toEqual(['b'])
    expect(ids({ lenses: ['FE 35mm', 'Fixed'] })).toEqual(['a', 'c'])
  })

  it('keeps photos rated at least the threshold, counting unrated as 0', () => {
    expect(ids({ rating: 3 })).toEqual(['a', 'b'])
    expect(ids({ rating: 0 })).toEqual(['a', 'b', 'c', 'd'])
  })

  it('filters by whole days and falls back to the next date when one does not parse', () => {
    expect(ids({ from: '2026-02-01', to: '2026-03-01' })).toEqual(['a', 'b'])
    expect(ids({ to: '2025-12-31' })).toEqual(['d'])
  })

  it('counts every match while returning only the requested page', () => {
    expect(selectSearchPage(library, { tags: ['trip', 'sea'], limit: 1 })).toEqual({ ids: ['a'], total: 3 })
  })
})
