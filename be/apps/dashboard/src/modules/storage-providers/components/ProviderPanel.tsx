import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'

import { Panel, StatusBadge } from '~/components/ui-kit'

import { storageProvidersI18nKeys } from '../constants'
import type { StorageProvider, StorageProviderFieldDefinition } from '../types'

const MAX_FACTS = 4

type ProviderPanelProps = {
  provider: StorageProvider
  typeLabel: string
  /** The provider's form fields; non-secret ones with a value become the facts list. */
  fields: ReadonlyArray<StorageProviderFieldDefinition>
  isActive: boolean
  busy: boolean
  onUseForUploads: () => void
  onEdit: () => void
  onRemove: () => void
}

/** One storage connection: name, type, its non-secret settings, and the actions on it. */
export function ProviderPanel({
  provider,
  typeLabel,
  fields,
  isActive,
  busy,
  onUseForUploads,
  onEdit,
  onRemove,
}: ProviderPanelProps) {
  const { t } = useTranslation()
  const facts = fields
    .filter(field => !field.sensitive && (provider.config[field.key] ?? '').trim().length > 0)
    .slice(0, MAX_FACTS)

  return (
    <Panel
      title={provider.name || t(storageProvidersI18nKeys.card.untitled)}
      description={typeLabel}
      actions={isActive ? <StatusBadge tone="ok">{t('storage.panel.in-use')}</StatusBadge> : null}
    >
      {facts.length > 0 ? (
        <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
          {facts.map(field => (
            <div key={field.key} className="contents">
              <dt className="text-text-tertiary truncate">{field.label}</dt>
              <dd className="text-text truncate">{provider.config[field.key]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-text-tertiary text-xs">{t(storageProvidersI18nKeys.card.notConfigured)}</p>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {isActive ? null : (
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onUseForUploads}>
            {t('storage.panel.use-for-uploads')}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onEdit}>
          {t(storageProvidersI18nKeys.card.edit)}
        </Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRemove}>
          {t('storage.panel.remove')}
        </Button>
      </div>
    </Panel>
  )
}
