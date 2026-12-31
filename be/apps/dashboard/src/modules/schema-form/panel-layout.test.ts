import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { isWidePanelField, panelFieldCaption } from './panel-layout'
import type { UiFieldComponentDefinition, UiFieldNode } from './types'

function field(component: UiFieldComponentDefinition, extra: Partial<UiFieldNode> = {}): UiFieldNode {
  return { type: 'field', id: 'f', key: 'k', title: 'Field', component, ...extra }
}

it('captions a field with its helper text before its description', () => {
  assert.equal(
    panelFieldCaption(
      field({ type: 'select' }, { description: 'Choose the projection.', helperText: 'Mercator is flat.' }),
    ),
    'Mercator is flat.',
  )
  assert.equal(
    panelFieldCaption(field({ type: 'text' }, { description: 'Appears in navigation.' })),
    'Appears in navigation.',
  )
  assert.equal(panelFieldCaption(field({ type: 'text' }, { description: '  ', helperText: null })), null)
})

it('spans both columns only for long text and switch rows', () => {
  assert.equal(isWidePanelField(field({ type: 'textarea' })), true)
  assert.equal(isWidePanelField(field({ type: 'switch' })), true)
  assert.equal(isWidePanelField(field({ type: 'text' })), false)
  assert.equal(isWidePanelField(field({ type: 'color' })), false)
  assert.equal(isWidePanelField(field({ type: 'select', options: ['a'] })), false)
  assert.equal(isWidePanelField(field({ type: 'multiSelect', options: ['a'] })), false)
})
