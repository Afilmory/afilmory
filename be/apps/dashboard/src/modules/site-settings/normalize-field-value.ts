import type { SchemaFormValue } from '../schema-form/types'

/** The value a site setting field holds after a change: the new value, or the field's empty value when cleared. */
export function normalizeFieldValue(
  value: SchemaFormValue | undefined,
  componentType: string | undefined,
): SchemaFormValue {
  return value ?? (componentType === 'switch' ? false : '')
}
