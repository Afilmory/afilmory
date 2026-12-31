import { Label } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Panel } from '~/components/ui-kit'

import { FieldRenderer } from './FieldRenderer'
import { isWidePanelField, panelFieldCaption } from './panel-layout'
import type {
  SchemaFormRendererProps,
  SchemaFormValue,
  SchemaRendererContext,
  SlotRenderer,
  UiFieldNode,
  UiNode,
} from './types'

type PanelRenderArgs<Key extends string> = {
  context: SchemaRendererContext<Key>
  onChange: (key: Key, value: SchemaFormValue) => void
  shouldRenderNode?: SchemaFormRendererProps<Key>['shouldRenderNode']
  renderSlot?: SlotRenderer<Key>
}

function Caption({ children }: { children: ReactNode }) {
  return <p className="text-text-tertiary text-xs">{children}</p>
}

/** label (14/20 medium) → control → one short caption; switches are a full row with the switch on the right. */
function PanelField<Key extends string>({ field, args }: { field: UiFieldNode<Key>, args: PanelRenderArgs<Key> }) {
  const { t } = useTranslation()
  const { context, onChange, renderSlot } = args
  const value = context.values[field.key]
  const caption = panelFieldCaption(field)
  const control = (
    <FieldRenderer
      field={field}
      value={value}
      onChange={onChange}
      renderSlot={renderSlot}
      context={context}
      variant="panels"
    />
  )

  if (field.component.type === 'switch') {
    return (
      <div className="flex items-center justify-between gap-4 md:col-span-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Label className="text-text text-sm font-medium">{field.title}</Label>
          {caption ? <Caption>{caption}</Caption> : null}
        </div>
        <div className="shrink-0">{control}</div>
      </div>
    )
  }

  const showSensitiveHint = field.isSensitive && typeof value === 'string' && value.length === 0

  return (
    <div className={clsxm('flex min-w-0 flex-col gap-1.5', isWidePanelField(field) && 'md:col-span-2')}>
      <Label className="text-text text-sm font-medium">{field.title}</Label>
      {control}
      {showSensitiveHint ? <Caption>{t('schema-form.secret.helper')}</Caption> : null}
      {caption ? <Caption>{caption}</Caption> : null}
    </div>
  )
}

/** Flattens a section's children into grid cells; a nested group becomes a sub-heading row, not a card. */
function renderPanelNodes<Key extends string>(
  nodes: ReadonlyArray<UiNode<Key>>,
  args: PanelRenderArgs<Key>,
): ReactNode[] {
  const cells: ReactNode[] = []

  for (const node of nodes) {
    if (args.shouldRenderNode && !args.shouldRenderNode(node, args.context)) {
      continue
    }

    if (node.type === 'field') {
      if (!node.hidden) {
        cells.push(<PanelField key={node.id} field={node} args={args} />)
      }
      continue
    }

    const children = renderPanelNodes(node.children, args)
    if (children.length === 0) {
      continue
    }

    cells.push(
      <h3
        key={node.id}
        className="text-text-secondary text-xs font-medium tracking-wide uppercase not-first:mt-2 md:col-span-2"
      >
        {node.title}
      </h3>,
      ...children,
    )
  }

  return cells
}

export function SchemaFormPanels<Key extends string>({
  schema,
  values,
  onChange,
  shouldRenderNode,
  renderSlot,
}: SchemaFormRendererProps<Key>) {
  const args: PanelRenderArgs<Key> = { context: { values }, onChange, shouldRenderNode, renderSlot }

  return (
    <>
      {schema.sections.map((section) => {
        if (shouldRenderNode && !shouldRenderNode(section, args.context)) {
          return null
        }

        const cells = renderPanelNodes(section.children, args)
        if (cells.length === 0) {
          return null
        }

        return (
          <Panel key={section.id} title={section.title}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{cells}</div>
          </Panel>
        )
      })}
    </>
  )
}
