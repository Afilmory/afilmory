import { describe, expect, it } from 'vitest'

import { getStorageSaleBlock } from './storage-sale.policy'

describe('getStorageSaleBlock', () => {
  it.each([
    ['free', { isActive: true }, 'requires_pro'],
    ['pro', { isActive: true }, null],
    ['pro', {}, null],
    ['pro', { isActive: false }, 'unavailable'],
    ['pro', undefined, 'unavailable'],
  ] as const)('on %s with %j returns %s', (planId, definition, expected) => {
    expect(getStorageSaleBlock(planId, definition)).toBe(expected)
  })
})
