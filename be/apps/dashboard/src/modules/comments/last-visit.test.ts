import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { commentsLastVisitKey, ensureLastVisit, readLastVisit, recordVisit, summarizeNewComments } from './last-visit'

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
  }
}

const DEC_29 = new Date('2026-12-29T08:00:00.000Z')
const DEC_31 = new Date('2026-12-31T09:00:00.000Z')

it('keys the last visit by workspace and user', () => {
  assert.notEqual(commentsLastVisitKey('user-1', 'ws-1'), commentsLastVisitKey('user-2', 'ws-1'))
  assert.notEqual(commentsLastVisitKey('user-1', 'ws-1'), commentsLastVisitKey('user-1', 'ws-2'))
})

it('reads nothing before the first visit and ignores a value that is not a time', () => {
  const key = commentsLastVisitKey('user-1', 'ws-1')
  assert.equal(readLastVisit(memoryStorage(), key), null)
  assert.equal(readLastVisit(memoryStorage({ [key]: 'yesterday' }), key), null)
  assert.equal(readLastVisit(memoryStorage({ [key]: DEC_29.toISOString() }), key), DEC_29.toISOString())
})

it('starts counting from the first time it is asked, so old comments are not all "new"', () => {
  const key = commentsLastVisitKey('user-1', 'ws-1')
  const storage = memoryStorage()
  assert.equal(ensureLastVisit(storage, key, DEC_29), DEC_29.toISOString())
  assert.equal(storage.data.get(key), DEC_29.toISOString())
  // A later read keeps the first baseline.
  assert.equal(ensureLastVisit(storage, key, DEC_31), DEC_29.toISOString())
})

it('a visit returns the previous baseline for this visit and moves the baseline to now', () => {
  const key = commentsLastVisitKey('user-1', 'ws-1')
  const storage = memoryStorage({ [key]: DEC_29.toISOString() })
  assert.equal(recordVisit(storage, key, DEC_31), DEC_29.toISOString())
  assert.equal(readLastVisit(storage, key), DEC_31.toISOString())
})

it('the first visit has nothing new', () => {
  const key = commentsLastVisitKey('user-1', 'ws-1')
  const storage = memoryStorage()
  assert.equal(recordVisit(storage, key, DEC_31), DEC_31.toISOString())
})

it('survives a storage that throws (private mode)', () => {
  const key = commentsLastVisitKey('user-1', 'ws-1')
  const broken = {
    getItem: () => {
      throw new Error('denied')
    },
    setItem: () => {
      throw new Error('denied')
    },
  }
  assert.equal(readLastVisit(broken, key), null)
  assert.equal(ensureLastVisit(broken, key, DEC_31), DEC_31.toISOString())
  assert.equal(recordVisit(broken, key, DEC_31), DEC_31.toISOString())
})

it('summarizes the new comments: count, distinct authors newest first, the newest photo', () => {
  const summary = summarizeNewComments(
    {
      comments: [
        { userId: 'ren', photo: { title: 'Kyoto, dusk' } },
        { userId: 'yui', photo: { title: 'Kyoto, dusk' } },
        { userId: 'ren', photo: { title: 'Biei' } },
        { userId: 'tom', photo: { title: 'Biei' } },
        { userId: 'mika', photo: { title: 'Street' } },
        { userId: 'gone', photo: { title: 'Street' } },
      ],
      users: { ren: { name: 'Ren' }, yui: { name: 'Yui' }, tom: { name: 'Tom' }, mika: { name: 'Mika' } },
      nextCursor: 'next',
    },
    DEC_29.toISOString(),
  )
  assert.deepEqual(summary, {
    count: 6,
    more: true,
    since: DEC_29.toISOString(),
    authors: ['Ren', 'Yui', 'Tom'],
    firstPhotoTitle: 'Kyoto, dusk',
  })
})

it('an empty page has no new comments', () => {
  assert.deepEqual(summarizeNewComments({ comments: [], users: {}, nextCursor: null }, DEC_29.toISOString()), {
    count: 0,
    more: false,
    since: DEC_29.toISOString(),
    authors: [],
    firstPhotoTitle: null,
  })
})
