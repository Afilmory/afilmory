import { clsxm } from '@afilmory/utils'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'

import { useBillingOverviewQuery } from '../../hooks'
import { sortDimensions, usageGridClass } from './usage-model'
import { UsageMeter } from './UsageMeter'

const usageSummaryI18nKeys = {
  title: 'plan.usage.summary.title',
  link: 'plan.usage.summary.link',
} as const satisfies Record<string, I18nKeys>

/** The home page's one-glance view of the plan; the plan page has the detail. */
export function PlanUsageSummary() {
  const { t } = useTranslation()
  const { data, isLoading, isError } = useBillingOverviewQuery()

  // The home page has its own stats; a failed usage read should not add noise there.
  if (isError) {
    return null
  }

  const dimensions = data ? sortDimensions(data.dimensions) : []
  const count = data ? dimensions.length : 4

  return (
    <LinearBorderPanel className="bg-background-tertiary/60 px-4 py-4 sm:px-5 sm:py-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-text text-sm font-semibold sm:text-base">{t(usageSummaryI18nKeys.title)}</h2>
          {data ? (
            <span className="bg-accent/10 text-accent truncate rounded-full px-2 py-0.5 text-[11px] font-semibold">
              {data.applicationPlan.name}
            </span>
          ) : (
            <span className="bg-fill/20 h-4 w-12 animate-pulse rounded-full" />
          )}
        </div>
        <Link
          to="/plan"
          className="text-text-secondary hover:text-text hover:bg-fill/50 -mr-2 flex shrink-0 items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-medium transition-all duration-200"
        >
          {t(usageSummaryI18nKeys.link)}
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <div className={clsxm('mt-4 grid grid-cols-1 gap-x-8 gap-y-5', usageGridClass(count))}>
        {isLoading || !data
          ? Array.from({ length: count }, (_, index) => `usage-summary-skeleton-${index}`).map(key => (
              <div key={key} className="space-y-2">
                <div className="bg-fill/20 h-3 w-24 animate-pulse rounded-full" />
                <div className="bg-fill/30 h-4 w-28 animate-pulse rounded" />
                <div className="bg-fill/20 h-1 w-full animate-pulse rounded-full" />
              </div>
            ))
          : dimensions.map(dimension => (
              <UsageMeter key={dimension.reason} dimension={dimension} variant="compact" />
            ))}
      </div>
    </LinearBorderPanel>
  )
}
