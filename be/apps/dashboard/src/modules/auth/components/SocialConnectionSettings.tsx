import { Button } from '@afilmory/ui'
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Notice, Panel } from '~/components/ui-kit'
import { getRequestErrorMessage } from '~/lib/errors'
import { parseServerDate } from '~/lib/server-date'

import type { SocialAccountRecord } from '../api/socialAccounts'
import {
  useLinkSocialAccountMutation,
  useSocialAccounts,
  useUnlinkSocialAccountMutation,
} from '../hooks/useSocialConnections'
import { useSocialProviders } from '../hooks/useSocialProviders'

/** Sign-in methods: one row per OAuth provider with when it was linked and Link / Disconnect. */
export function SocialConnectionSettings() {
  const providersQuery = useSocialProviders()
  const accountsQuery = useSocialAccounts()
  const linkMutation = useLinkSocialAccountMutation()
  const unlinkMutation = useUnlinkSocialAccountMutation()
  const { t, i18n } = useTranslation()

  const providers = providersQuery.data?.providers ?? []
  const accountsByProvider = useMemo(() => {
    const map = new Map<string, SocialAccountRecord>()
    accountsQuery.data?.forEach((account) => {
      map.set(account.providerId, account)
    })
    return map
  }, [accountsQuery.data])
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }), [i18n.language])

  const linkingProvider = linkMutation.variables?.provider
  const unlinkingProvider = unlinkMutation.variables?.providerId
  const linkedAccountsCount = accountsQuery.data?.length ?? 0

  const handleConnect = useCallback(
    async (providerId: string, providerName: string) => {
      const url = new URL(window.location.href)
      url.searchParams.set('auth-flow', 'link')
      url.searchParams.set('provider', providerId)

      try {
        const result = await linkMutation.mutateAsync({
          provider: providerId,
          callbackURL: url.toString(),
          errorCallbackURL: url.toString(),
        })

        if (result.redirect) {
          window.location.assign(result.url)
        }
        else {
          window.open(result.url, '_blank', 'noopener,noreferrer')
        }
      }
      catch (error) {
        toast.error(t('auth.social.toast.connect-failure', { provider: providerName }), {
          description: getRequestErrorMessage(error, t('common.retry-later')),
        })
      }
    },
    [linkMutation, t],
  )

  const handleDisconnect = useCallback(
    async (providerId: string, providerName: string, accountId?: string) => {
      try {
        await unlinkMutation.mutateAsync({ providerId, accountId })
        toast.success(t('auth.social.toast.disconnect-success', { provider: providerName }))
      }
      catch (error) {
        toast.error(t('auth.social.toast.disconnect-failure'), {
          description: getRequestErrorMessage(error, t('common.retry-later')),
        })
      }
    },
    [unlinkMutation, t],
  )

  const title = t('auth.social.section.label')

  if (providersQuery.isLoading || accountsQuery.isLoading) {
    return (
      <Panel title={title}>
        <div className="space-y-2">
          {['a', 'b'].map(key => (
            <div key={key} className="bg-fill/30 h-8 animate-pulse rounded" />
          ))}
        </div>
      </Panel>
    )
  }

  if (providersQuery.isError || accountsQuery.isError) {
    const failed = providersQuery.isError ? providersQuery : accountsQuery
    return (
      <Notice
        tone="bad"
        title={getRequestErrorMessage(
          failed.error,
          t(providersQuery.isError ? 'auth.social.error.providers' : 'auth.social.error.accounts'),
        )}
        onRetry={() => failed.refetch()}
        retrying={failed.isFetching}
      />
    )
  }

  if (providers.length === 0) {
    return <Panel title={title} description={t('auth.social.empty.title')} />
  }

  return (
    <Panel title={title}>
      <ul className="divide-separator flex flex-col divide-y">
        {providers.map((provider) => {
          const linkedAccount = accountsByProvider.get(provider.id)
          const isLinking = linkMutation.isPending && linkingProvider === provider.id
          const isUnlinking = unlinkMutation.isPending && unlinkingProvider === provider.id
          const isLastLinkedProvider = Boolean(linkedAccount) && linkedAccountsCount <= 1

          return (
            <li key={provider.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className="text-text w-20 shrink-0 text-sm">{provider.name}</span>
              <span className="text-text-secondary min-w-0 flex-1 truncate text-xs">
                {linkedAccount
                  ? t('account.signin.linked', { date: formatDate(dateFormatter, linkedAccount.createdAt) })
                  : isLastLinkedProvider
                    ? null
                    : t('account.signin.not-linked')}
                {isLastLinkedProvider ? ` · ${t('auth.social.provider.last-warning')}` : null}
              </span>
              {linkedAccount ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isUnlinking || isLastLinkedProvider}
                  isLoading={isUnlinking}
                  loadingText={t('auth.social.provider.disconnecting')}
                  onClick={() => handleDisconnect(provider.id, provider.name, linkedAccount.accountId)}
                >
                  {t('auth.social.provider.disconnect')}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isLinking}
                  isLoading={isLinking}
                  loadingText={t('auth.social.provider.connecting')}
                  onClick={() => handleConnect(provider.id, provider.name)}
                >
                  {t('account.signin.link')}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}

function formatDate(formatter: Intl.DateTimeFormat, value: string): string {
  const date = parseServerDate(value)
  return Number.isNaN(date.getTime()) ? value : formatter.format(date)
}
