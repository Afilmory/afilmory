import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { SessionResponse } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY } from '~/modules/auth/api/session'
import { authClient } from '~/modules/auth/auth-client'
import { buildCheckoutSuccessUrl } from '~/modules/billing/creem-utils'

import type { ManagedStoragePlanSummary } from './types'

export function useStorageCheckout() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const session = (queryClient.getQueryData<SessionResponse | null>(AUTH_SESSION_QUERY_KEY)
    ?? null) as SessionResponse | null
  const tenantId = session?.requestedWorkspace?.id ?? null
  const tenantSlug = session?.requestedWorkspace?.slug ?? null
  const creemCustomerId = session?.user?.creemCustomerId ?? null
  const [activeAction, setActiveAction] = useState<string | null>(null)

  const checkout = async (plan: ManagedStoragePlanSummary) => {
    const productId = plan.payment?.creemProductId ?? null
    if (!tenantId || !productId) {
      toast.error(t('photos.storage.managed.toast.checkout-unavailable'))
      return
    }
    const metadata: Record<string, string> = { tenantId, storagePlanId: plan.id }
    if (tenantSlug) {
      metadata.tenantSlug = tenantSlug
    }

    setActiveAction(plan.id)
    try {
      const { data, error } = await authClient.creem.createCheckout({
        productId,
        successUrl: buildCheckoutSuccessUrl(tenantSlug, plan.extraPhotos ? 'photo-pack' : 'storage'),
        metadata,
      })
      if (error) {
        throw new Error(error.message ?? t('photos.storage.managed.toast.checkout-failure'))
      }
      if (data?.url) {
        window.location.href = data.url
        return
      }
      toast.error(t('photos.storage.managed.toast.missing-checkout-url'))
    }
    catch (error) {
      toast.error(error instanceof Error ? error.message : t('photos.storage.managed.toast.checkout-failure'))
    }
    finally {
      setActiveAction(null)
    }
  }

  const openPortal = async () => {
    if (!creemCustomerId) {
      toast.error(t('photos.storage.managed.toast.checkout-unavailable'))
      return
    }
    setActiveAction('portal')
    try {
      const { data, error } = await authClient.creem.createPortal({ customerId: creemCustomerId })
      if (error) {
        throw new Error(error.message ?? t('photos.storage.managed.toast.portal-failure'))
      }
      if (data?.url) {
        window.location.href = data.url
        return
      }
      toast.error(t('photos.storage.managed.toast.missing-portal-url'))
    }
    catch (error) {
      toast.error(error instanceof Error ? error.message : t('photos.storage.managed.toast.portal-failure'))
    }
    finally {
      setActiveAction(null)
    }
  }

  return { activeAction, checkout, creemCustomerId, openPortal, tenantId }
}
