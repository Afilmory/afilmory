import type { ModalComponent } from '@afilmory/ui'
import { Button, DialogDescription, DialogHeader, DialogTitle } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { Notice } from '~/components/ui-kit'
import { getI18n } from '~/i18n'
import type { ManagedStoragePlanSummary } from '~/modules/storage-plans'
import { PhotoPackCard, useManagedStoragePlansQuery, useStorageCheckout } from '~/modules/storage-plans'

const managedStorageI18nKeys = {
  title: 'photos.storage.managed.title',
  description: 'photos.storage.managed.description',
  quotaTitle: 'photos.storage.managed.quota.title',
  quotaDescription: 'photos.storage.managed.quota.description',
  unavailable: 'photos.storage.managed.unavailable',
  empty: 'photos.storage.managed.empty',
  capacityLabel: 'photos.storage.managed.capacity.label',
  capacityUnlimited: 'photos.storage.managed.capacity.unlimited',
  capacityUnknown: 'photos.storage.managed.capacity.unknown',
  priceLabel: 'photos.storage.managed.price.label',
  priceFree: 'photos.storage.managed.price.free',
  actionsSubscribe: 'photos.storage.managed.actions.subscribe',
  actionsSwitch: 'photos.storage.managed.actions.switch',
  actionsCurrent: 'photos.storage.managed.actions.current',
  actionsCancel: 'photos.storage.managed.actions.cancel',
  actionsLoading: 'photos.storage.managed.actions.loading',
  actionsManage: 'photos.storage.managed.actions.manage',
  errorLoad: 'photos.storage.managed.error.load',
} as const

export interface ManagedStoragePlansModalProps {
  reason?: 'quota-exceeded'
}

export const ManagedStoragePlansModal: ModalComponent<ManagedStoragePlansModalProps> = ({ dismiss, reason }) => {
  const { t } = useTranslation()
  const plansQuery = useManagedStoragePlansQuery()
  const navigate = useNavigate()
  const { activeAction, checkout, creemCustomerId, openPortal, tenantId } = useStorageCheckout()
  const canBuyPacks = plansQuery.data?.canBuyPacks ?? false
  const goToPlans = () => {
    dismiss()
    navigate('/plan')
  }

  return (
    <div className="flex h-full max-h-[85vh] flex-col">
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold leading-none tracking-tight">
          {t(reason === 'quota-exceeded' ? managedStorageI18nKeys.quotaTitle : managedStorageI18nKeys.title)}
        </DialogTitle>
        <DialogDescription className="text-text-secondary text-sm">
          {t(
            reason === 'quota-exceeded' ? managedStorageI18nKeys.quotaDescription : managedStorageI18nKeys.description,
          )}
        </DialogDescription>
      </DialogHeader>

      <div className="mt-6 space-y-4">
        {plansQuery.data?.managedStorageEnabled && !canBuyPacks ? (
          <Notice
            tone="info"
            title={t('storage.managed.modal.requires-pro.title')}
            actions={(
              <Button type="button" size="sm" onClick={goToPlans}>
                {t('plan.pack.upgrade')}
              </Button>
            )}
          >
            {t('storage.managed.modal.requires-pro.description')}
          </Notice>
        ) : null}
        {plansQuery.isLoading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {Array.from({ length: 2 }, (_, index) => `skeleton-${index}`).map(key => (
              <div key={key} className="bg-background-tertiary h-64 animate-pulse rounded-lg" />
            ))}
          </div>
        ) : plansQuery.isError ? (
          <Notice
            tone="bad"
            title={t(managedStorageI18nKeys.errorLoad)}
            onRetry={() => plansQuery.refetch()}
            retrying={plansQuery.isFetching}
          />
        ) : !plansQuery.data?.managedStorageEnabled ? (
          <div className="rounded-lg border border-fill-tertiary bg-background-tertiary p-4 text-sm text-text-secondary">
            {t(managedStorageI18nKeys.unavailable)}
          </div>
        ) : plansQuery.data.availablePlans.length === 0 ? (
          <div className="rounded-lg border border-fill-tertiary bg-background-tertiary p-4 text-sm text-text-secondary">
            {t(managedStorageI18nKeys.empty)}
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {plansQuery.data.availablePlans.map(plan =>
              plan.extraPhotos ? (
                <PhotoPackCard
                  key={plan.id}
                  pack={plan}
                  owned={plansQuery.data?.activePacks ?? 0}
                  canBuy={canBuyPacks}
                  isProcessing={activeAction !== null}
                  onBuy={() => checkout(plan)}
                  onManage={creemCustomerId ? openPortal : undefined}
                  onUpgrade={goToPlans}
                />
              ) : (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  isCurrent={plansQuery.data?.currentPlanId === plan.id}
                  hasCurrentPlan={Boolean(plansQuery.data?.currentPlanId)}
                  isProcessing={activeAction !== null}
                  onCheckout={() => checkout(plan)}
                  onPortal={openPortal}
                  canCheckout={Boolean(canBuyPacks && plan.payment?.creemProductId && tenantId)}
                  canManage={Boolean(
                    plansQuery.data?.currentPlanId === plan.id && plan.payment?.creemProductId && creemCustomerId,
                  )}
                  isActiveAction={activeAction === plan.id}
                />
              ))}
          </div>
        )}
      </div>
    </div>
  )
}

ManagedStoragePlansModal.contentClassName = 'w-[700px] max-w-[85vw]'
function PlanCard({
  plan,
  isCurrent,
  hasCurrentPlan,
  isProcessing,
  onCheckout,
  onPortal,
  canCheckout,
  canManage,
  isActiveAction,
}: {
  plan: ManagedStoragePlanSummary
  isCurrent: boolean
  hasCurrentPlan: boolean
  isProcessing: boolean
  onCheckout: () => void
  onPortal: () => void
  canCheckout: boolean
  canManage: boolean
  isActiveAction: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language ?? i18n.resolvedLanguage ?? 'en'

  const { priceFormatter, numberFormatter } = useMemo(() => {
    return {
      priceFormatter: new Intl.NumberFormat(locale, { minimumFractionDigits: 0, maximumFractionDigits: 2 }),
      numberFormatter: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
    }
  }, [locale])

  const hasPrice
    = plan.pricing
      && plan.pricing.monthlyPrice !== null
      && plan.pricing.monthlyPrice !== undefined
      && Number.isFinite(plan.pricing.monthlyPrice)

  const priceLabel = hasPrice
    ? t(managedStorageI18nKeys.priceLabel, {
        price: formatPrice(plan.pricing!.monthlyPrice as number, plan.pricing!.currency ?? null, priceFormatter),
      })
    : t(managedStorageI18nKeys.priceFree)

  const capacityLabel = formatCapacity(plan.capacityBytes, numberFormatter)
  const actionLabel = isCurrent
    ? t(managedStorageI18nKeys.actionsCurrent)
    : hasCurrentPlan
      ? t(managedStorageI18nKeys.actionsSwitch)
      : t(managedStorageI18nKeys.actionsSubscribe)

  const showManage = isCurrent && canManage
  const primaryAction = showManage ? onPortal : onCheckout
  const primaryLabel = showManage ? t(managedStorageI18nKeys.actionsManage) : actionLabel
  const shouldDisable = isProcessing || (!showManage && (isCurrent || !canCheckout))

  return (
    <div
      className={clsxm(
        'border-fill-tertiary bg-background-tertiary flex h-full flex-col rounded-lg border transition-all duration-200',
        isCurrent && 'border-accent/60 bg-background',
        !isCurrent && 'hover:border-fill-secondary',
      )}
    >
      {/* Header Section */}
      <div className="border-fill-tertiary flex items-start justify-between gap-3 border-b p-5">
        <div className="flex-1 min-w-0">
          <h3 className="text-text text-lg font-semibold leading-tight">{plan.name}</h3>
          {plan.description ? (
            <p className="text-text-tertiary mt-2 text-sm leading-relaxed whitespace-pre-line">{plan.description}</p>
          ) : null}
        </div>
        {isCurrent ? (
          <span className="text-accent border-accent/40 bg-accent/10 shrink-0 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap">
            {t(managedStorageI18nKeys.actionsCurrent)}
          </span>
        ) : null}
      </div>

      {/* Features Section */}
      <div className="flex-1 p-5 space-y-4">
        <div>
          <p className="text-text-secondary mb-1.5 text-xs font-medium uppercase tracking-wider">
            {t('plan.quotas.label.storage')}
          </p>
          <p className="text-text text-base font-semibold">{capacityLabel}</p>
        </div>
        <div>
          <p className="text-text-secondary mb-1.5 text-xs font-medium uppercase tracking-wider">
            {t('plan.pack.price')}
          </p>
          <p className="text-text text-base font-semibold">{priceLabel}</p>
        </div>
      </div>

      {/* Action Button */}
      <div className="border-fill-tertiary border-t p-5">
        <Button
          type="button"
          className="w-full"
          variant={isCurrent ? 'secondary' : 'primary'}
          disabled={shouldDisable}
          onClick={primaryAction}
        >
          {isProcessing && isActiveAction ? t(managedStorageI18nKeys.actionsLoading) : primaryLabel}
        </Button>
      </div>
    </div>
  )
}

function formatCapacity(bytes: number | null, formatter: Intl.NumberFormat) {
  const { t } = getI18n()
  if (bytes === null) {
    return t(managedStorageI18nKeys.capacityUnlimited)
  }
  if (bytes === undefined || bytes <= 0 || Number.isNaN(bytes)) {
    return t(managedStorageI18nKeys.capacityUnknown)
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  const formattedValue = formatter.format(value >= 10 ? Math.round(value) : value)
  return t(managedStorageI18nKeys.capacityLabel, { value: `${formattedValue} ${units[exponent]}` })
}

function formatPrice(value: number, currency: string | null | undefined, formatter: Intl.NumberFormat) {
  const formatted = formatter.format(value)
  const normalizedCurrency = currency?.toUpperCase()?.trim()
  return normalizedCurrency ? `${normalizedCurrency} ${formatted}` : formatted
}
