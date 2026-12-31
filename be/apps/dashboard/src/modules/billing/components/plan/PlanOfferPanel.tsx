import { Button } from '@afilmory/ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Panel } from '~/components/ui-kit'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import type { BillingPlanQuota, BillingPlanSummary } from '../../types'

const QUOTA_ROWS = [
  ['libraryItemLimit', 'plan.quotas.label.libraryItemLimit', 'plan.quotas.unit.photos'],
  ['monthlyAssetProcessLimit', 'plan.quotas.label.monthlyAssetProcessLimit', 'plan.quotas.unit.photos'],
  ['customDomainLimit', 'plan.quotas.label.customDomainLimit', null],
  ['maxUploadSizeMb', 'plan.quotas.label.maxUploadSizeMb', 'plan.quotas.unit.megabytes'],
] as const satisfies ReadonlyArray<readonly [keyof BillingPlanQuota, I18nKeys, I18nKeys | null]>

const PLAN_DESCRIPTION_KEYS: Record<string, I18nKeys> = {
  pro: 'plan.description.pro',
  friend: 'plan.description.friend',
}

interface PlanOfferPanelProps {
  plan: BillingPlanSummary
  isProcessing: boolean
  canCheckout: boolean
  onCheckout: () => void
}

/** A plan the workspace can move up to: what it adds and the checkout that starts it. */
export function PlanOfferPanel({ plan, isProcessing, canCheckout, onCheckout }: PlanOfferPanelProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language ?? i18n.resolvedLanguage ?? 'en'
  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const hasProduct = Boolean(plan.payment?.creemProductId)
  const price = plan.pricing?.monthlyPrice
  const currency = plan.pricing?.currency?.toUpperCase() ?? ''

  const formatQuota = (value: number | null, unitKey: I18nKeys | null) => {
    if (value === null) {
      return t('plan.quotas.unlimited')
    }
    const numeral = numberFormatter.format(value)
    return unitKey ? t(unitKey, { value: numeral }) : numeral
  }

  return (
    <Panel
      title={plan.name}
      description={PLAN_DESCRIPTION_KEYS[plan.planId] ? t(PLAN_DESCRIPTION_KEYS[plan.planId]) : plan.description}
      actions={
        typeof price === 'number' ? (
          <span className="text-text text-sm font-semibold">
            {t('photos.storage.managed.price.label', {
              price: `${currency} ${price.toLocaleString(locale, { maximumFractionDigits: 2 })}`.trim(),
            })}
          </span>
        ) : null
      }
    >
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 text-sm">
        {plan.storageBytes !== undefined && (
          <>
            <dt className="text-text-tertiary">{t('plan.quotas.label.storage')}</dt>
            <dd className="text-text text-right font-medium">
              {plan.storageBytes === null
                ? t('plan.quotas.unlimited')
                : plan.storageBytes === 0
                  ? t('plan.usage.status.not-included')
                  : formatBytes(plan.storageBytes)}
            </dd>
          </>
        )}
        {QUOTA_ROWS.map(([key, labelKey, unitKey]) => (
          <div key={key} className="contents">
            <dt className="text-text-tertiary">{t(labelKey)}</dt>
            <dd className="text-text text-right font-medium">{formatQuota(plan.quotas[key], unitKey)}</dd>
          </div>
        ))}
      </dl>
      <Button
        type="button"
        className="mt-4 w-full"
        size="sm"
        disabled={!hasProduct || !canCheckout || isProcessing}
        isLoading={isProcessing}
        onClick={onCheckout}
      >
        {hasProduct ? t('plan.offer.upgrade', { plan: plan.name }) : t('plan.checkout.coming-soon')}
      </Button>
    </Panel>
  )
}
