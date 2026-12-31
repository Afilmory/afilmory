import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { shouldSheetCloseOnEscape } from './side-sheet-escape'

type FakeNode = { id: string, contains: (other: FakeNode) => boolean }
/** A dialog element; `children` are elements inside it (contains() is true for itself and them). */
function node(id: string, children: FakeNode[] = []): FakeNode {
  const self: FakeNode = { id, contains: other => other === self || children.includes(other) }
  return self
}

const sheet = node('sheet')
const insideSheet = node('popover-in-sheet')
const sheetWithChild = node('sheet', [insideSheet])
const prompt = node('prompt')

it('closes when the sheet is the only dialog', () => {
  assert.equal(shouldSheetCloseOnEscape({ defaultPrevented: false }, sheet, [sheet]), true)
})

it('stays open when a prompt or modal is open above it', () => {
  assert.equal(shouldSheetCloseOnEscape({ defaultPrevented: false }, sheet, [sheet, prompt]), false)
})

it('stays open when something else already handled the Escape', () => {
  assert.equal(shouldSheetCloseOnEscape({ defaultPrevented: true }, sheet, [sheet]), false)
})

it('ignores dialogs that live inside the sheet itself', () => {
  assert.equal(
    shouldSheetCloseOnEscape({ defaultPrevented: false }, sheetWithChild, [sheetWithChild, insideSheet]),
    true,
  )
})

it('closes when the sheet element is not mounted yet', () => {
  assert.equal(shouldSheetCloseOnEscape({ defaultPrevented: false }, null, [prompt]), true)
})
