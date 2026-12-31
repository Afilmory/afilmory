import { Button, Modal } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useTranslation } from 'react-i18next'

import { Panel, StatusBadge } from '~/components/ui-kit'
import { useBillingOverviewQuery } from '~/modules/billing'
import { createUsageValueFormatter, resolveUsageState } from '~/modules/billing/components/usage/usage-model'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'
import { useManagedStoragePlansQuery } from '~/modules/storage-plans'

import { ManagedStoragePlansModal } from './ManagedStoragePlansModal'

type ManagedStoragePanelProps = {
  isActive: boolean
  canToggle: boolean
  busy: boolean
  onMakeActive: () => void
  onMakeInactive: () => void
}

/** Afilmory-hosted storage: capacity, what it holds (from the billing overview), and switching uploads to it. */
export function ManagedStoragePanel({
  isActive,
  canToggle,
  busy,
  onMakeActive,
  onMakeInactive,
}: ManagedStoragePanelProps) {
  const { t, i18n } = useTranslation()
  const plansQuery = useManagedStoragePlansQuery()
  const overviewQuery = useBillingOverviewQuery()
  const currentPlan = plansQuery.data?.currentPlan ?? null
  const unavailable = Boolean(
    plansQuery.data && !plansQuery.data.managedStorageEnabled && plansQuery.data.availablePlans.length === 0,
  )

  const dimensions = overviewQuery.data?.dimensions ?? []
  const storage = dimensions.find(dimension => dimension.reason === 'storage')
  const photos = storage ? dimensions.find(dimension => dimension.reason === 'library_items') : undefined
  const numberFormatter = new Intl.NumberFormat(i18n.language)
  const formatValue = createUsageValueFormatter(numberFormatter)
  const storageState = storage ? resolveUsageState(storage) : null
  const meterTone: 'neutral' | 'warn' | 'bad'
    = storageState?.status === 'near'
      ? 'warn'
      : storageState?.status === 'reached' || storageState?.status === 'over'
        ? 'bad'
        : 'neutral'

  const capacity = currentPlan?.capacityBytes
  const description = unavailable
    ? t('photos.storage.managed.unavailable')
    : typeof capacity === 'number' && capacity > 0 && overviewQuery.data
      ? t('storage.managed.hosted-with', {
          capacity: formatBytes(capacity),
          plan: overviewQuery.data.applicationPlan.name,
        })
      : t('storage.managed.hosted')

  const openPlans = () => Modal.present(ManagedStoragePlansModal, {}, { dismissOnOutsideClick: true })

  return (
    <Panel
      title={t('storage.managed.title')}
      description={description}
      actions={(
        <>
          {isActive ? <StatusBadge tone="ok">{t('storage.panel.in-use')}</StatusBadge> : null}
          {photos ? (
            <StatusBadge>
              {t('storage.managed.photos', { count: photos.used, formatted: numberFormatter.format(photos.used) })}
            </StatusBadge>
          ) : null}
        </>
      )}
    >
      {storage && storageState ? (
        <div>
          <div className="text-text-secondary flex items-center justify-between gap-2 text-xs">
            <span>
              {formatValue(storage.used, storage.unit)}
              {storage.limit === null
                ? ''
                : ` ${t('plan.meter.limit.of', { limit: formatValue(storage.limit, storage.unit) })}`}
            </span>
            {meterTone === 'neutral' ? null : (
              <StatusBadge tone={meterTone === 'warn' ? 'warn' : 'bad'}>
                {t(
                  storageState.status === 'near'
                    ? 'plan.usage.status.near'
                    : storageState.status === 'over'
                      ? 'plan.usage.status.over'
                      : 'plan.usage.status.reached',
                )}
              </StatusBadge>
            )}
          </div>
          <div
            className="bg-fill-secondary mt-2 h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round((storageState.fill ?? 0) * 100)}
          >
            <div
              className={clsxm(
                'h-full rounded-full',
                meterTone === 'warn' ? 'bg-orange' : meterTone === 'bad' ? 'bg-red' : 'bg-text-secondary',
              )}
              style={{ width: `${Math.round((storageState.fill ?? 0) * 100)}%` }}
            />
          </div>
        </div>
      ) : null}
      <div className="mt-3.5 flex flex-wrap gap-2">
        {canToggle && !isActive ? (
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={onMakeActive}>
            {t('storage.panel.use-for-uploads')}
          </Button>
        ) : null}
        {canToggle && isActive ? (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onMakeInactive}>
            {t('storage.managed.stop-using')}
          </Button>
        ) : null}
        <Button
          type="button"
          variant={currentPlan ? 'ghost' : 'secondary'}
          size="sm"
          disabled={plansQuery.isLoading || plansQuery.isError || unavailable}
          onClick={openPlans}
        >
          {t(currentPlan ? 'plan.usage.action.more-storage' : 'storage.managed.see-plans')}
        </Button>
      </div>
    </Panel>
  )
}
