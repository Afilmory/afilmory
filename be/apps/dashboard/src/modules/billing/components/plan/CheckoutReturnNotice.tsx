import { Button } from '@afilmory/ui'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router'

import { Notice } from '~/components/ui-kit'
import { AUTH_SESSION_QUERY_KEY } from '~/modules/auth/api/session'

import type { CheckoutReturn } from '../../checkout-return'
import { detectCheckoutReturn, stripCheckoutParams } from '../../checkout-return'
import { BILLING_QUERY_KEY } from '../../hooks'

const TITLE_KEYS = {
  'plan': 'plan.checkout-return.plan',
  'photo-pack': 'plan.checkout-return.photo-pack',
  'storage': 'plan.checkout-return.storage',
  'unknown': 'plan.checkout-return.unknown',
} as const satisfies Record<CheckoutReturn['kind'], I18nKeys>

/** The provider's webhook can land a moment after the redirect, so the limits are read again once more. */
const LATE_WEBHOOK_REFETCH_MS = 5000

/** Shown once when checkout sends the owner back: confirms what was bought and refreshes the limits. */
export function CheckoutReturnNotice() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [checkoutReturn, setCheckoutReturn] = useState<CheckoutReturn | null>(() =>
    detectCheckoutReturn(location.search))
  const [returnedAt] = useState(() => new Date())

  useEffect(() => {
    if (!checkoutReturn) {
      return
    }
    navigate({ pathname: location.pathname, search: stripCheckoutParams(location.search) }, { replace: true })
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: BILLING_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: AUTH_SESSION_QUERY_KEY })
    }
    refresh()
    const timer = window.setTimeout(refresh, LATE_WEBHOOK_REFETCH_MS)
    return () => window.clearTimeout(timer)
    // Runs once for the return that opened the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutReturn])

  const date = useMemo(
    () => new Intl.DateTimeFormat(i18n.language ?? 'en', { month: 'short', day: 'numeric' }).format(returnedAt),
    [i18n.language, returnedAt],
  )

  if (!checkoutReturn) {
    return null
  }

  return (
    <Notice
      tone="info"
      title={t(TITLE_KEYS[checkoutReturn.kind])}
      actions={(
        <Button type="button" variant="ghost" size="xs" onClick={() => setCheckoutReturn(null)}>
          {t('plan.checkout-return.dismiss')}
        </Button>
      )}
    >
      {t('plan.checkout-return.detail', { date })}
    </Notice>
  )
}
