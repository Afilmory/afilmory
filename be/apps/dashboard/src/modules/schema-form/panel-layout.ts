import type { UiFieldNode } from './types'

/** The one caption under a field in the panels layout: helper text when there is one, else the description. */
export function panelFieldCaption(field: UiFieldNode<string>): string | null {
  const caption = field.helperText?.trim() || field.description?.trim()
  return caption || null
}

/** Fields that take both columns of the panels grid: long text, and switches (which render as a full row). */
export function isWidePanelField(field: UiFieldNode<string>): boolean {
  return field.component.type === 'textarea' || field.component.type === 'switch'
}
