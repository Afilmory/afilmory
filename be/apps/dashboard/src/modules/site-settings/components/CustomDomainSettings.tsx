import { Button, FormHelperText, Input, Prompt } from '@afilmory/ui'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'

import { resolveWorkspaceHost } from '~/components/common/workspace-links'
import { Notice, Panel } from '~/components/ui-kit'
import type { SessionResponse } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY } from '~/modules/auth/api/session'
import { presentBillingUpgradeModal } from '~/modules/billing'

import {
  useDeleteTenantDomainMutation,
  useRequestTenantDomainMutation,
  useTenantDomainsQuery,
  useVerifyTenantDomainMutation,
} from '../hooks'
import type { TenantDomain } from '../types'
import { DomainPanel } from './DomainPanel'

/** Domain page body: one panel per custom domain, adding one (or the Pro upsell on Free), and the Afilmory address. */
export function CustomDomainSettings() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const session = queryClient.getQueryData<SessionResponse | null>(AUTH_SESSION_QUERY_KEY) ?? null
  const host = resolveWorkspaceHost(session?.requestedWorkspace?.slug)
  const [domainInput, setDomainInput] = useState('')
  const domainsQuery = useTenantDomainsQuery()
  const requestMutation = useRequestTenantDomainMutation()
  const verifyMutation = useVerifyTenantDomainMutation()
  const deleteMutation = useDeleteTenantDomainMutation()

  const domains = domainsQuery.data?.domains ?? []
  const cnameTarget = domainsQuery.data?.cnameTarget ?? '—'
  const limit = domainsQuery.data?.customDomainLimit
  const isFree = limit === 0
  const canAdd = Boolean(domainsQuery.data) && !isFree && (limit == null || domains.length < limit)

  const handleAdd = () => {
    const normalized = domainInput.trim().toLowerCase()
    if (!normalized) {
      toast.error(t('settings.domain.toast.input-required'))
      return
    }
    requestMutation.mutate(normalized, { onSuccess: () => setDomainInput('') })
  }

  const handleCheck = (domain: TenantDomain) => {
    if (isFree) {
      presentBillingUpgradeModal('plan', 'custom-domain')
      return
    }
    verifyMutation.mutate(domain.id)
  }

  const handleRemove = (domain: TenantDomain) => {
    Prompt.prompt({
      title: t('domain.remove.title', { domain: domain.domain }),
      description: t('domain.remove.description'),
      variant: 'danger',
      onConfirmText: t('domain.remove.confirm'),
      onCancelText: t('domain.remove.cancel'),
      onConfirm: () => deleteMutation.mutate(domain.id),
    })
  }

  if (domainsQuery.isError) {
    return (
      <Notice
        tone="bad"
        title={t('domain.error.load')}
        onRetry={() => domainsQuery.refetch()}
        retrying={domainsQuery.isFetching}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {domainsQuery.isLoading ? <div className="bg-background-tertiary/60 h-[180px] animate-pulse" /> : null}
      {domains.map(domain => (
        <DomainPanel
          key={domain.id}
          domain={domain}
          cnameTarget={cnameTarget}
          isChecking={verifyMutation.isPending && verifyMutation.variables === domain.id}
          isRemoving={deleteMutation.isPending && deleteMutation.variables === domain.id}
          onCheck={() => handleCheck(domain)}
          onRemove={() => handleRemove(domain)}
        />
      ))}
      {isFree ? (
        <Panel
          title={t('plan.upgrade-modal.custom-domain.title')}
          description={t('plan.upgrade-modal.custom-domain.description')}
          actions={(
            <Button type="button" size="sm" onClick={() => navigate('/plan')}>
              {t('settings.domain.input.upgrade-cta')}
            </Button>
          )}
        />
      ) : null}
      {canAdd ? (
        <Panel title={t('domain.add.title')}>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault()
              handleAdd()
            }}
          >
            <Input
              value={domainInput}
              onChange={event => setDomainInput(event.target.value)}
              placeholder={t('settings.domain.input.placeholder')}
              aria-label={t('settings.domain.input.label')}
              disabled={requestMutation.isPending}
              className="sm:flex-1"
            />
            <Button type="submit" size="md" isLoading={requestMutation.isPending} disabled={!domainInput.trim()}>
              {t('domain.add.submit')}
            </Button>
          </form>
          <FormHelperText className="text-text-tertiary mt-2">{t('settings.domain.input.helper')}</FormHelperText>
        </Panel>
      ) : null}
      {host ? (
        <Panel title={t('domain.address.title')} description={t('domain.address.description', { host })} />
      ) : null}
    </div>
  )
}
