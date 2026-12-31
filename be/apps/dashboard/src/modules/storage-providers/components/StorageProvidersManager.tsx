import { Button, Modal, Prompt } from '@afilmory/ui'
import { Lock, Plus } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { useSetPhotoSyncAutoRun } from '~/atoms/photo-sync'
import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { Notice, Panel } from '~/components/ui-kit'
import { getRequestErrorMessage } from '~/lib/errors'
import { useManagedStoragePlansQuery } from '~/modules/storage-plans'

import { MANAGED_STORAGE_ACTIVE_ID, storageProvidersI18nKeys } from '../constants'
import { useStorageProviderSchemaQuery, useStorageProvidersQuery, useUpdateStorageProvidersMutation } from '../hooks'
import type { StorageProvider } from '../types'
import { createEmptyProvider, reorderProvidersByActive } from '../utils'
import { ManagedStoragePanel } from './ManagedStoragePanel'
import { ProviderEditModal } from './ProviderEditModal'
import { ProviderPanel } from './ProviderPanel'

/** Storage page body: one panel per connection plus managed storage; every change saves at once. */
export function StorageProvidersManager() {
  const { t } = useTranslation()
  const providersQuery = useStorageProvidersQuery()
  const schemaQuery = useStorageProviderSchemaQuery()
  const updateMutation = useUpdateStorageProvidersMutation()
  const managedPlansQuery = useManagedStoragePlansQuery()
  const navigate = useNavigate()
  const setPhotoSyncAutoRun = useSetPhotoSyncAutoRun()

  const providerForm = schemaQuery.data ?? null
  const providers = useMemo(() => providersQuery.data?.providers ?? [], [providersQuery.data])
  const activeProviderId = providersQuery.data?.activeProviderId ?? null
  const managedActive = activeProviderId === MANAGED_STORAGE_ACTIVE_ID
  const busy = updateMutation.isPending

  const typeLabels = useMemo(
    () => new Map((providerForm?.types ?? []).map(type => [type.value, type.label])),
    [providerForm],
  )
  const orderedProviders = useMemo(
    () => reorderProvidersByActive(providers, activeProviderId),
    [providers, activeProviderId],
  )

  const persist = (nextProviders: StorageProvider[], nextActiveId: string | null, onDone?: () => void) => {
    const hadProviders = providers.length > 0
    updateMutation.mutate(
      { providers: nextProviders, activeProviderId: nextActiveId },
      {
        onSuccess: () => {
          onDone?.()
          if (!hadProviders && nextProviders.length > 0) {
            Prompt.prompt({
              title: t(storageProvidersI18nKeys.prompt.title),
              description: t(storageProvidersI18nKeys.prompt.description),
              onConfirmText: t(storageProvidersI18nKeys.prompt.confirm),
              onCancelText: t(storageProvidersI18nKeys.prompt.cancel),
              onConfirm: () => {
                setPhotoSyncAutoRun('apply')
                navigate('/photos?sheet=import')
              },
            })
          }
        },
        onError: (error) => {
          toast.error(
            t(storageProvidersI18nKeys.status.error, {
              reason: getRequestErrorMessage(error, t('errors.request.generic')),
            }),
          )
        },
      },
    )
  }

  const handleSaveProvider = (saved: StorageProvider) => {
    const exists = providers.some(provider => provider.id === saved.id)
    const nextProviders = exists
      ? providers.map(provider => (provider.id === saved.id ? saved : provider))
      : [...providers, saved]
    // The first connection becomes the one new uploads use.
    const nextActiveId = !activeProviderId && !exists && providers.length === 0 ? saved.id : activeProviderId
    persist(nextProviders, nextActiveId, () => toast.success(t('storage.toast.saved')))
  }

  const openEditor = (provider: StorageProvider) => {
    if (!providerForm) {
      return
    }
    Modal.present(
      ProviderEditModal,
      { provider, activeProviderId, providerSchema: providerForm, onSave: handleSaveProvider, onSetActive: () => {} },
      { dismissOnOutsideClick: false },
    )
  }

  const handleAdd = () => {
    if (providerForm) {
      openEditor(createEmptyProvider(providerForm.types[0]?.value ?? 's3'))
    }
  }

  const handleRemove = (provider: StorageProvider) => {
    const name = provider.name || t(storageProvidersI18nKeys.card.untitled)
    const inUse = provider.id === activeProviderId
    Prompt.prompt({
      title: t('storage.remove.title', { name }),
      description: `${t('storage.remove.description')}${inUse ? ` ${t('storage.remove.in-use')}` : ''}`,
      variant: 'danger',
      onConfirmText: t('storage.remove.confirm'),
      onCancelText: t('storage.remove.cancel'),
      onConfirm: () => {
        persist(
          providers.filter(candidate => candidate.id !== provider.id),
          inUse ? null : activeProviderId,
          () => toast.success(t('storage.toast.removed', { name })),
        )
      },
    })
  }

  const headerAction = (
    <MainPageLayout.Actions>
      <Button type="button" variant="secondary" size="sm" disabled={!providerForm || busy} onClick={handleAdd}>
        <Plus className="size-3.5" />
        {t('storage.actions.add')}
      </Button>
    </MainPageLayout.Actions>
  )

  if (providersQuery.isError || schemaQuery.isError) {
    return (
      <>
        {headerAction}
        <Notice
          tone="bad"
          title={t(storageProvidersI18nKeys.errors.load)}
          retrying={providersQuery.isFetching || schemaQuery.isFetching}
          onRetry={() => {
            void providersQuery.refetch()
            void schemaQuery.refetch()
          }}
        >
          {getRequestErrorMessage(providersQuery.error ?? schemaQuery.error, t('common.unknown-error'))}
        </Notice>
      </>
    )
  }

  if (!providersQuery.data || !providerForm) {
    return (
      <>
        {headerAction}
        <div className="grid gap-4 md:grid-cols-2">
          {['a', 'b'].map(key => (
            <div key={key} className="bg-background-tertiary/60 h-[180px] animate-pulse" />
          ))}
        </div>
      </>
    )
  }

  return (
    <>
      {headerAction}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {orderedProviders.map(provider => (
          <ProviderPanel
            key={provider.id}
            provider={provider}
            typeLabel={typeLabels.get(provider.type) ?? provider.type}
            fields={providerForm.fields[provider.type] ?? []}
            isActive={provider.id === activeProviderId}
            busy={busy}
            onUseForUploads={() => persist(providers, provider.id)}
            onEdit={() => openEditor(provider)}
            onRemove={() => handleRemove(provider)}
          />
        ))}
        {providers.length === 0 ? (
          <Panel
            title={t(storageProvidersI18nKeys.empty.title)}
            description={t(storageProvidersI18nKeys.empty.description)}
          >
            <Button type="button" size="sm" disabled={busy} onClick={handleAdd}>
              <Plus className="size-3.5" />
              {t('storage.actions.add')}
            </Button>
          </Panel>
        ) : null}
        <ManagedStoragePanel
          isActive={managedActive}
          canToggle={Boolean(managedPlansQuery.data?.currentPlan)}
          busy={busy}
          onMakeActive={() => persist(providers, MANAGED_STORAGE_ACTIVE_ID)}
          onMakeInactive={() => persist(providers, null)}
        />
      </div>
      <p className="text-text-tertiary mt-3.5 flex items-center gap-1.5 text-xs">
        <Lock className="size-3" aria-hidden />
        {t('storage.security.caption')}
      </p>
    </>
  )
}
