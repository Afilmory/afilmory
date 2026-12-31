import type { ReactNode } from 'react'

export type UiFieldComponentType
  = 'color' | 'multiSelect' | 'secret' | 'select' | 'slot' | 'switch' | 'text' | 'textarea'

interface UiFieldComponentBase<Type extends UiFieldComponentType> {
  readonly type: Type
}

export interface UiTextInputComponent extends UiFieldComponentBase<'text'> {
  readonly inputType?: 'text' | 'email' | 'url' | 'number'
  readonly placeholder?: string
  readonly autoComplete?: string
  readonly autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
  readonly autoCorrect?: boolean
}

export interface UiSecretInputComponent extends UiFieldComponentBase<'secret'> {
  readonly placeholder?: string
  readonly autoComplete?: string
  readonly revealable?: boolean
}

export interface UiTextareaComponent extends UiFieldComponentBase<'textarea'> {
  readonly placeholder?: string
  readonly minRows?: number
  readonly maxRows?: number
}

export interface UiSelectComponent extends UiFieldComponentBase<'select'> {
  readonly placeholder?: string
  readonly options?: readonly string[]
  readonly allowCustom?: boolean
  readonly presentation?: 'automatic' | 'menu' | 'navigationLink' | 'segmented'
}

export interface UiMultiSelectComponent extends UiFieldComponentBase<'multiSelect'> {
  readonly options: readonly string[]
}

export interface UiColorComponent extends UiFieldComponentBase<'color'> {
  readonly supportsOpacity?: boolean
}

export interface UiSwitchComponent extends UiFieldComponentBase<'switch'> {
  readonly trueLabel?: string
  readonly falseLabel?: string
}

export interface UiSlotComponent<Key extends string = string> extends UiFieldComponentBase<'slot'> {
  readonly name: string
  readonly fields?: ReadonlyArray<{
    key: Key
    label?: string
    required?: boolean
  }>
  readonly props?: Readonly<Record<string, unknown>>
}

export type UiFieldComponentDefinition<Key extends string = string>
  = | UiColorComponent
    | UiMultiSelectComponent
    | UiTextInputComponent
    | UiSecretInputComponent
    | UiTextareaComponent
    | UiSelectComponent
    | UiSwitchComponent
    | UiSlotComponent<Key>

interface BaseUiNode {
  readonly id: string
  readonly title: string
  readonly description?: string | null
}

export interface UiFieldNode<Key extends string = string> extends BaseUiNode {
  readonly type: 'field'
  readonly key: Key
  readonly component: UiFieldComponentDefinition<Key>
  readonly helperText?: string | null
  readonly docUrl?: string | null
  readonly isSensitive?: boolean
  readonly required?: boolean
  readonly icon?: string
  readonly hidden?: boolean
}

export interface UiGroupNode<Key extends string = string> extends BaseUiNode {
  readonly type: 'group'
  readonly icon?: string
  readonly children: ReadonlyArray<UiNode<Key>>
}

export interface UiSectionNode<Key extends string = string> extends BaseUiNode {
  readonly type: 'section'
  readonly icon?: string
  readonly layout?: {
    readonly columns?: number
  }
  readonly children: ReadonlyArray<UiNode<Key>>
}

export type UiNode<Key extends string = string> = UiSectionNode<Key> | UiGroupNode<Key> | UiFieldNode<Key>

export interface UiSchema<Key extends string = string> {
  readonly version: string
  readonly title: string
  readonly description?: string | null
  readonly sections: ReadonlyArray<UiSectionNode<Key>>
}

export interface UiSchemaResponse<Key extends string = string, Value = string | null> {
  readonly schema: UiSchema<Key>
  readonly values?: Partial<Record<Key, Value>>
}

export type SchemaFormValue = string | number | boolean | null

export interface SchemaRendererContext<Key extends string> {
  readonly values: SchemaFormState<Key>
}

export type SlotRenderer<Key extends string> = (
  field: UiFieldNode<Key> & { component: UiSlotComponent<Key> },
  context: SchemaRendererContext<Key>,
  onChange: (key: Key, value: SchemaFormValue) => void,
) => ReactNode

export interface SchemaFormRendererProps<Key extends string> {
  schema: UiSchema<Key>
  values: SchemaFormState<Key>
  onChange: (key: Key, value: SchemaFormValue) => void
  shouldRenderNode?: (node: UiNode<Key>, context: SchemaRendererContext<Key>) => boolean
  renderSlot?: SlotRenderer<Key>
  /** `panels`: each section is a flat ui-kit Panel with fields in a two-column grid (Appearance). */
  variant?: 'default' | 'panels'
}

export type SchemaFormState<Key extends string = string> = Record<Key, SchemaFormValue | undefined>
