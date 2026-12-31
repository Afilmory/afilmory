import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { Notice } from '~/components/ui-kit'
import { useBillingOverviewQuery, useTenantPlanQuery } from '~/modules/billing'
import { BillingHistoryPanel } from '~/modules/billing/components/plan/BillingHistoryPanel'
import { CheckoutReturnNotice } from '~/modules/billing/components/plan/CheckoutReturnNotice'
import { PlanOfferPanel } from '~/modules/billing/components/plan/PlanOfferPanel'
import { PlanEndingNotice, PlanOverviewPanel } from '~/modules/billing/components/plan/PlanOverviewPanel'
import { usePlanCheckout } from '~/modules/billing/components/plan/usePlanCheckout'
import { PhotoPackSection, useManagedStoragePlansQuery } from '~/modules/storage-plans'

export function Component() {
  const { t } = useTranslation()
  const overviewQuery = useBillingOverviewQuery()
  const planQuery = useTenantPlanQuery()
  const storagePlansQuery = useManagedStoragePlansQuery()
  const { checkout, pending, canCheckout } = usePlanCheckout()

  const overview = overviewQuery.data
  const plan = planQuery.data?.plan ?? null
  const availablePlans = planQuery.data?.availablePlans ?? []
  const freePlan = availablePlans.find(candidate => candidate.planId === 'free') ?? null
  const isFree = overview?.applicationPlan.id === 'free'
  const offers = isFree ? availablePlans.filter(candidate => candidate.planId !== 'free') : []
  const upgradeTarget = offers.find(candidate => candidate.payment?.creemProductId)
  const showPhotoPack = Boolean(storagePlansQuery.data?.canBuyPacks)

  return (
    <MainPageLayout title={t('nav.plan')} description={t('page.plan.description')}>
      <div className="flex flex-col gap-4">
        <CheckoutReturnNotice />
        {overviewQuery.isError ? (
          <Notice
            tone="bad"
            title={t('plan.error.overview')}
            onRetry={() => overviewQuery.refetch()}
            retrying={overviewQuery.isFetching}
          />
        ) : !overview ? (
          <PlanSkeleton />
        ) : (
          <>
            <PlanOverviewPanel
              overview={overview}
              plan={plan}
              onUpgrade={upgradeTarget && canCheckout ? () => checkout(upgradeTarget) : undefined}
            />
            <PlanEndingNotice overview={overview} freePlan={freePlan} />
          </>
        )}
        {planQuery.isError ? (
          <Notice
            tone="bad"
            title={t('plan.error.plans')}
            onRetry={() => planQuery.refetch()}
            retrying={planQuery.isFetching}
          />
        ) : null}
        {offers.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {offers.map(offer => (
              <PlanOfferPanel
                key={offer.planId}
                plan={offer}
                canCheckout={canCheckout}
                isProcessing={pending === offer.planId}
                onCheckout={() => checkout(offer)}
              />
            ))}
          </div>
        ) : null}
        <div className={showPhotoPack ? 'grid items-start gap-4 md:grid-cols-2' : 'flex flex-col gap-4'}>
          <PhotoPackSection />
          <BillingHistoryPanel />
        </div>
      </div>
    </MainPageLayout>
  )
}

function PlanSkeleton() {
  return (
    <div className="bg-background-tertiary/60 p-5">
      <div className="bg-fill/40 h-5 w-1/3 animate-pulse rounded" />
      <div className="bg-fill/30 mt-2 h-3 w-1/2 animate-pulse rounded" />
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {['a', 'b', 'c', 'd'].map(key => (
          <div key={key} className="bg-fill/20 h-[86px] animate-pulse rounded-lg" />
        ))}
      </div>
    </div>
  )
}
