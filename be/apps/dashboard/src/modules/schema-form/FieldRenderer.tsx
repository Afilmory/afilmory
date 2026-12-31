import {
  Button,
  Checkbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type {
  SchemaFormValue,
  SchemaRendererContext,
  SlotRenderer,
  UiFieldComponentDefinition,
  UiFieldNode,
  UiSlotComponent,
} from './types'
import { normalizeColorPickerValue, parseMultiSelectValue, updateMultiSelectValue } from './utils'

export type FieldControlVariant = 'default' | 'panels'

/** Control chrome per layout; `panels` matches the ui-kit `.input` (36px, solid hairline, rounded-lg). */
const CONTROL_CLASS: Record<FieldControlVariant, string> = {
  default: 'border-fill-tertiary/50 bg-background focus:border-accent/40',
  panels: 'border-fill-tertiary bg-background rounded-lg focus:border-accent/40',
}
const SINGLE_LINE_CLASS: Record<FieldControlVariant, string> = { default: '', panels: 'h-9' }

function SecretFieldInput<Key extends string>({
  component,
  fieldKey,
  value,
  onChange,
  controlClassName,
}: {
  component: Extract<UiFieldComponentDefinition<Key>, { type: 'secret' }>
  fieldKey: Key
  value: string
  onChange: (key: Key, value: SchemaFormValue) => void
  controlClassName: string
}) {
  const [revealed, setRevealed] = useState(false)
  const { t } = useTranslation()

  return (
    <div className="flex w-full items-center gap-2">
      <Input
        type={revealed ? 'text' : 'password'}
        value={value}
        onInput={event => onChange(fieldKey, event.currentTarget.value)}
        placeholder={component.placeholder ?? ''}
        autoComplete={component.autoComplete}
        className={clsxm(controlClassName, 'flex-1')}
      />
      {component.revealable ? (
        <Button
          type="button"
          onClick={() => setRevealed(prev => !prev)}
          variant="ghost"
          size="sm"
          className="border-fill-tertiary/50 text-text-secondary hover:bg-fill/30 hover:text-text border"
        >
          {revealed ? t('schema-form.secret.hide') : t('schema-form.secret.show')}
        </Button>
      ) : null}
    </div>
  )
}

type FieldRendererProps<Key extends string> = {
  field: UiFieldNode<Key>
  value: SchemaFormValue | undefined
  onChange: (key: Key, value: SchemaFormValue) => void
  renderSlot?: SlotRenderer<Key>
  context: SchemaRendererContext<Key>
  variant?: FieldControlVariant
}

export function FieldRenderer<Key extends string>({
  field,
  value,
  onChange,
  renderSlot,
  context,
  variant = 'default',
}: FieldRendererProps<Key>) {
  const { component } = field
  const { t } = useTranslation()
  const controlClass = CONTROL_CLASS[variant]
  const singleLineClass = clsxm(controlClass, SINGLE_LINE_CLASS[variant])

  if (component.type === 'slot') {
    return renderSlot
      ? renderSlot(field as UiFieldNode<Key> & { component: UiSlotComponent<Key> }, context, onChange)
      : null
  }

  if (component.type === 'color') {
    const stringValue = typeof value === 'string' ? value : ''
    const pickerValue = normalizeColorPickerValue(stringValue)
    if (variant === 'panels') {
      return (
        <div className="relative">
          <label
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 cursor-pointer overflow-hidden rounded"
            style={{ backgroundColor: pickerValue }}
          >
            <input
              type="color"
              value={pickerValue}
              aria-label={field.title}
              className="absolute inset-0 cursor-pointer opacity-0"
              onInput={event => onChange(field.key, event.currentTarget.value.toUpperCase())}
            />
          </label>
          <Input
            value={stringValue}
            onInput={event => onChange(field.key, event.currentTarget.value)}
            placeholder="#86C9AE"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={clsxm(singleLineClass, 'pl-9 font-mono uppercase')}
          />
        </div>
      )
    }
    return (
      <div className="flex items-center gap-3">
        <label className="border-fill-tertiary/50 relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-full border">
          <span className="absolute inset-1 rounded-full" style={{ backgroundColor: pickerValue }} />
          <input
            type="color"
            value={pickerValue}
            aria-label={field.title}
            className="absolute inset-0 cursor-pointer opacity-0"
            onInput={event => onChange(field.key, event.currentTarget.value.toUpperCase())}
          />
        </label>
        <Input
          value={stringValue}
          onInput={event => onChange(field.key, event.currentTarget.value)}
          placeholder="#86C9AE"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={clsxm(controlClass, 'flex-1 font-mono uppercase')}
        />
      </div>
    )
  }

  if (component.type === 'multiSelect') {
    const selected = new Set(parseMultiSelectValue(value))
    return (
      <div
        className={clsxm(
          'bg-background divide-fill-tertiary/40 divide-y rounded-lg border',
          variant === 'panels' ? 'border-fill-tertiary' : 'border-fill-tertiary/50',
        )}
      >
        {component.options.map(option => (
          <label key={option} className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
            <Checkbox
              checked={selected.has(option)}
              aria-label={option}
              onCheckedChange={checked =>
                onChange(field.key, updateMultiSelectValue(value, option, checked === true))}
            />
            <span>{formatOptionLabel(option)}</span>
          </label>
        ))}
      </div>
    )
  }

  if (component.type === 'textarea') {
    const stringValue = typeof value === 'string' ? value : value == null ? '' : String(value)
    return (
      <Textarea
        value={stringValue}
        onInput={event => onChange(field.key, event.currentTarget.value)}
        placeholder={component.placeholder ?? ''}
        rows={component.minRows ?? 3}
        className={controlClass}
      />
    )
  }

  if (component.type === 'select') {
    const stringValue = typeof value === 'string' ? value : value == null ? '' : String(value)
    return (
      <Select value={stringValue} onValueChange={nextValue => onChange(field.key, nextValue)}>
        <SelectTrigger className={singleLineClass}>
          <SelectValue placeholder={component.placeholder ?? t('schema-form.select.placeholder')} />
        </SelectTrigger>
        <SelectContent className="border-fill-tertiary bg-background">
          {component.options?.map(option => (
            <SelectItem key={option} value={option}>
              {formatOptionLabel(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }

  if (component.type === 'secret') {
    const stringValue = typeof value === 'string' ? value : value == null ? '' : String(value)
    return (
      <SecretFieldInput
        component={component}
        fieldKey={field.key}
        value={stringValue}
        onChange={onChange}
        controlClassName={singleLineClass}
      />
    )
  }

  if (component.type === 'switch') {
    const checked = Boolean(value)
    const label = checked ? component.trueLabel : component.falseLabel
    return (
      <div className="flex items-center gap-2">
        <Switch checked={checked} onCheckedChange={next => onChange(field.key, next)} />
        {label ? <span className="text-text-secondary text-xs">{label}</span> : null}
      </div>
    )
  }

  const stringValue = typeof value === 'string' ? value : value == null ? '' : String(value)
  const inputType = component.type === 'text' ? (component.inputType ?? 'text') : 'text'

  return (
    <Input
      type={inputType}
      value={stringValue}
      onInput={event => onChange(field.key, event.currentTarget.value)}
      placeholder={component.placeholder ?? ''}
      autoComplete={component.autoComplete}
      autoCapitalize={component.autoCapitalize}
      autoCorrect={component.autoCorrect === undefined ? undefined : component.autoCorrect ? 'on' : 'off'}
      className={singleLineClass}
    />
  )
}

function formatOptionLabel(option: string): string {
  if (option === 'maplibre') {
    return 'MapLibre'
  }
  return option.length === 0 ? option : `${option[0].toUpperCase()}${option.slice(1)}`
}
