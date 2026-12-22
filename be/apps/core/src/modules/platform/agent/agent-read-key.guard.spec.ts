import 'reflect-metadata'

import { describe, expect, it } from 'vitest'

import { matchesAgentReadKey } from './agent-read-key.guard'

const KEY = 'a'.repeat(64)

describe('matchesAgentReadKey', () => {
  it('accepts the configured key', () => {
    expect(matchesAgentReadKey(`Bearer ${KEY}`, KEY)).toBe(true)
  })

  it.each([
    ['no header', undefined],
    ['another key', `Bearer ${'b'.repeat(64)}`],
    ['a prefix of the key', `Bearer ${KEY.slice(0, 32)}`],
    ['the key without a scheme', KEY],
    ['an empty key', 'Bearer '],
  ])('rejects %s', (_name, header) => {
    expect(matchesAgentReadKey(header, KEY)).toBe(false)
  })

  it.each([undefined, ''])('stays closed while the configured key is %j', (key) => {
    expect(matchesAgentReadKey('Bearer ', key)).toBe(false)
    expect(matchesAgentReadKey('Bearer undefined', key)).toBe(false)
  })
})
