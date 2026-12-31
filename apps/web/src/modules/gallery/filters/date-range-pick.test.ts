import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { pickRangeDay } from './date-range-pick'

describe('pickRangeDay', () => {
  it('sets the start, then moves on to the end', () => {
    assert.deepEqual(pickRangeDay(null, 'from', '2024-05-01'), {
      range: { from: '2024-05-01', to: null },
      editing: 'to',
    })
  })

  it('closes after the end is picked', () => {
    assert.deepEqual(pickRangeDay({ from: '2024-05-01', to: null }, 'to', '2024-05-09'), {
      range: { from: '2024-05-01', to: '2024-05-09' },
      editing: null,
    })
  })

  it('restarts the range when the end is picked before the start', () => {
    assert.deepEqual(pickRangeDay({ from: '2024-05-10', to: null }, 'to', '2024-05-02'), {
      range: { from: '2024-05-02', to: null },
      editing: 'to',
    })
  })

  it('drops the end when a new start falls after it', () => {
    assert.deepEqual(pickRangeDay({ from: '2024-05-01', to: '2024-05-09' }, 'from', '2024-05-20'), {
      range: { from: '2024-05-20', to: null },
      editing: 'to',
    })
  })

  it('moves the start inside an existing range and keeps the end', () => {
    assert.deepEqual(pickRangeDay({ from: '2024-05-01', to: '2024-05-09' }, 'from', '2024-05-03'), {
      range: { from: '2024-05-03', to: '2024-05-09' },
      editing: 'to',
    })
  })
})
