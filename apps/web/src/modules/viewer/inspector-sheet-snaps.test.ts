import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { dragSheetHeight, resolveInspectorSheetSnaps, settleInspectorSheet } from './inspector-sheet-snaps'

describe('resolveInspectorSheetSnaps', () => {
  it('gives a compact and an expanded height for a phone', () => {
    assert.deepEqual(resolveInspectorSheetSnaps(844), { compact: 380, expanded: 776 })
  })

  it('keeps the expanded height clear of the top edge and above the compact one on short screens', () => {
    const snaps = resolveInspectorSheetSnaps(500)
    assert.ok(snaps.expanded <= 500 - 24)
    assert.ok(snaps.compact <= snaps.expanded)
  })
})

describe('settleInspectorSheet', () => {
  const snaps = { compact: 380, expanded: 776 }

  it('goes to the nearer height when released slowly', () => {
    assert.equal(settleInspectorSheet({ height: 500, velocity: 0, snaps }), 'compact')
    assert.equal(settleInspectorSheet({ height: 650, velocity: 0, snaps }), 'expanded')
  })

  it('follows a flick', () => {
    assert.equal(settleInspectorSheet({ height: 420, velocity: 900, snaps }), 'expanded')
    assert.equal(settleInspectorSheet({ height: 700, velocity: -900, snaps }), 'compact')
    assert.equal(settleInspectorSheet({ height: 360, velocity: -900, snaps }), 'closed')
  })

  it('closes when dragged well below the compact height', () => {
    assert.equal(settleInspectorSheet({ height: 200, velocity: 0, snaps }), 'closed')
    assert.equal(settleInspectorSheet({ height: 330, velocity: 0, snaps }), 'compact')
  })
})

describe('dragSheetHeight', () => {
  it('follows the finger between zero and the expanded height, with resistance past it', () => {
    const snaps = { compact: 380, expanded: 776 }
    assert.equal(dragSheetHeight({ startHeight: 380, deltaY: -100, snaps }), 480)
    assert.equal(dragSheetHeight({ startHeight: 380, deltaY: 500, snaps }), 0)
    const over = dragSheetHeight({ startHeight: 776, deltaY: -100, snaps })
    assert.ok(over > 776 && over < 876)
  })
})
