import assert from 'node:assert/strict'

import { it } from 'vitest'

import { resolveCommentAuthorName } from './comment-author'

const users = {
  alice: { id: 'alice', name: 'Alice', image: null },
  bob: { id: 'bob', name: 'Bob', image: null },
}
const labels = {
  you: 'You',
  user: (id: string) => `User ${id}`,
  anonymous: 'Anonymous',
}

it('names the author of the comment it is given, not the one being rendered', () => {
  const parent = { userId: 'alice' }
  const reply = { userId: 'bob' }

  assert.equal(resolveCommentAuthorName(parent, users, null, labels), 'Alice')
  assert.equal(resolveCommentAuthorName(reply, users, null, labels), 'Bob')
})

it('calls the signed-in viewer "you"', () => {
  assert.equal(resolveCommentAuthorName({ userId: 'bob' }, users, 'bob', labels), 'You')
})

it('falls back to a short id, then anonymous, when the user is unknown', () => {
  assert.equal(resolveCommentAuthorName({ userId: 'user-123456789' }, users, null, labels), 'User 456789')
  assert.equal(resolveCommentAuthorName({ userId: '' }, users, null, labels), 'Anonymous')
})
