import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { authClient } from '~/modules/auth/auth-client'

import { buildCheckoutSuccessUrl } from '../../creem-utils'
import { useBillingSession } from '../../hooks'
import type { BillingPlanSummary } from '../../types'

/** Creem checkout for an application plan and the Creem billing portal; tracks which one is opening. */
export function usePlanCheckout() {
  const { t } = useTranslation()
  const { tenantId, tenantSlug, creemCustomerId } = useBillingSession()
  const [pending, setPending] = useState<string | null>(null)

  const checkout = async (plan: BillingPlanSummary) => {
    const productId = plan.payment?.creemProductId ?? null
    if (!tenantId || !productId) {
      toast.error(t('plan.toast.checkout-unavailable'))
      return
    }
    const metadata: Record<string, string> = { tenantId, planId: plan.planId }
    if (tenantSlug) {
      metadata.tenantSlug = tenantSlug
    }
    setPending(plan.planId)
    try {
      const { data, error } = await authClient.creem.createCheckout({
        productId,
        successUrl: buildCheckoutSuccessUrl(tenantSlug, 'plan'),
        metadata,
      })
      if (error) {
        throw new Error(error.message ?? t('plan.toast.checkout-failure'))
      }
      if (data?.url) {
        window.location.href = data.url
        return
      }
      toast.error(t('plan.toast.missing-checkout-url'))
    }
    catch (error) {
      toast.error(error instanceof Error ? error.message : t('plan.toast.checkout-failure'))
    }
    finally {
      setPending(null)
    }
  }

  const openPortal = async () => {
    if (!creemCustomerId) {
      toast.error(t('plan.toast.missing-portal-account'))
      return
    }
    setPending('portal')
    try {
      const { data, error } = await authClient.creem.createPortal({ customerId: creemCustomerId })
      if (error) {
        throw new Error(error.message ?? t('plan.toast.portal-failure'))
      }
      if (data?.url) {
        window.location.href = data.url
        return
      }
      toast.error(t('plan.toast.missing-portal-url'))
    }
    catch (error) {
      toast.error(error instanceof Error ? error.message : t('plan.toast.portal-failure'))
    }
    finally {
      setPending(null)
    }
  }

  return { checkout, openPortal, pending, canOpenPortal: Boolean(creemCustomerId), canCheckout: Boolean(tenantId) }
}
