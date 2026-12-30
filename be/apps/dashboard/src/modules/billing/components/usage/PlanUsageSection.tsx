import { Button, Modal } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { RotateCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'
import { ManagedStoragePlansModal } from '~/modules/storage-providers/components/ManagedStoragePlansModal'

import { useBillingOverviewQuery } from '../../hooks'
import type { BillingOverview, BillingQuotaDimension } from '../../types'
import { resolveUsageState, sortDimensions, usageGridClass, usageTone } from './usage-model'
import { UsageMeter } from './UsageMeter'

const usageSectionI18nKeys = {
  title: 'plan.usage.title',
  description: 'plan.usage.description',
  plan: 'plan.usage.current-plan',
  storagePlan: 'plan.usage.storage-plan',
  errorPrefix: 'plan.usage.error',
  errorUnknown: 'plan.error.unknown',
  retry: 'plan.usage.retry',
  moreStorage: 'plan.usage.action.more-storage',
} as const satisfies Record<string, I18nKeys>

export function PlanUsageSection() {
  const { t } = useTranslation()
  const { data, isLoading, isError, error, refetch, isFetching } = useBillingOverviewQuery()

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-text text-base font-semibold">{t(usageSectionI18nKeys.title)}</h2>
          <p className="text-text-tertiary text-sm">{t(usageSectionI18nKeys.description)}</p>
        </div>
        {data && <PlanFacts overview={data} />}
      </div>

      {isLoading ? (
        <UsageSkeleton />
      ) : isError || !data ? (
        <LinearBorderPanel className="bg-red/5 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-red text-sm">
              {t(usageSectionI18nKeys.errorPrefix)}
              {' '}
              {error instanceof Error ? error.message : t(usageSectionI18nKeys.errorUnknown)}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="gap-2"
              disabled={isFetching}
              onClick={() => refetch()}
            >
              <RotateCw className={clsxm('size-3.5', isFetching && 'animate-spin')} aria-hidden />
              {t(usageSectionI18nKeys.retry)}
            </Button>
          </div>
        </LinearBorderPanel>
      ) : (
        <UsageGrid dimensions={data.dimensions} />
      )}
    </section>
  )
}

function UsageGrid({ dimensions }: { dimensions: BillingQuotaDimension[] }) {
  const { t } = useTranslation()
  const sorted = sortDimensions(dimensions)
  const ownStorage = !dimensions.some(dimension => dimension.reason === 'storage')

  return (
    <div className={clsxm('grid grid-cols-1 gap-3 sm:gap-4', usageGridClass(sorted.length))}>
      {sorted.map((dimension) => {
        const tone = dimension.reason === 'storage' ? usageTone(resolveUsageState(dimension).status) : 'neutral'
        return (
          <UsageMeter
            key={dimension.reason}
            dimension={dimension}
            ownStorage={ownStorage}
            action={
              tone !== 'neutral' ? (
                <Button
                  type="button"
                  variant="text"
                  size="sm"
                  className="shrink-0 text-xs"
                  onClick={() => presentStoragePlans(tone === 'critical')}
                >
                  {t(usageSectionI18nKeys.moreStorage)}
                </Button>
              ) : undefined
            }
          />
        )
      })}
    </div>
  )
}

function presentStoragePlans(full: boolean) {
  Modal.present(ManagedStoragePlansModal, full ? { reason: 'quota-exceeded' } : {}, { dismissOnOutsideClick: true })
}

function PlanFacts({ overview }: { overview: BillingOverview }) {
  const { t } = useTranslation()
  const onManagedStorage = overview.dimensions.some(dimension => dimension.reason === 'storage')
  const storagePlan = onManagedStorage ? overview.storagePlan : null

  return (
    <dl className="flex flex-wrap items-center gap-2 text-xs">
      <PlanFact label={t(usageSectionI18nKeys.plan)} value={overview.applicationPlan.name} />
      {storagePlan && <PlanFact label={t(usageSectionI18nKeys.storagePlan)} value={storagePlan.name} />}
    </dl>
  )
}

function PlanFact({ label, value }: { label: string, value: string }) {
  return (
    <div className="border-fill-tertiary bg-background flex items-center gap-1.5 rounded-lg border px-2.5 py-1">
      <dt className="text-text-tertiary">{label}</dt>
      <dd className="text-text font-medium">{value}</dd>
    </div>
  )
}

function UsageSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className={clsxm('grid grid-cols-1 gap-3 sm:gap-4', usageGridClass(count))}>
      {Array.from({ length: count }, (_, index) => `usage-skeleton-${index}`).map(key => (
        <LinearBorderPanel key={key} className="bg-background-tertiary/60 p-4 sm:p-5">
          <div className="bg-fill/20 h-3 w-24 animate-pulse rounded-full" />
          <div className="bg-fill/30 mt-4 h-7 w-32 animate-pulse rounded-md" />
          <div className="bg-fill/20 mt-4 h-1.5 w-full animate-pulse rounded-full" />
          <div className="bg-fill/15 mt-4 h-3 w-40 max-w-full animate-pulse rounded-full" />
        </LinearBorderPanel>
      ))}
    </div>
  )
}
