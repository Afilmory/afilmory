import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { normalizeFieldValue } from './normalize-field-value'

it('keeps the value a field was changed to', () => {
  assert.equal(normalizeFieldValue('My gallery', 'text'), 'My gallery')
  assert.equal(normalizeFieldValue(true, 'switch'), true)
  assert.equal(normalizeFieldValue(false, 'switch'), false)
  assert.equal(normalizeFieldValue(0, 'text'), 0)
  assert.equal(normalizeFieldValue('', 'text'), '')
})

it('turns a cleared value into the empty value of its field', () => {
  assert.equal(normalizeFieldValue(null, 'switch'), false)
  assert.equal(normalizeFieldValue(undefined, 'switch'), false)
  assert.equal(normalizeFieldValue(null, 'text'), '')
  assert.equal(normalizeFieldValue(undefined, undefined), '')
})
