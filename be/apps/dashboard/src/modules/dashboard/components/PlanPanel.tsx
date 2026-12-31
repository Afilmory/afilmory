import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { MeterTone } from '~/components/ui-kit'
import { Meter, Notice, Panel, StatusBadge } from '~/components/ui-kit'
import { resolveUsageState, USAGE_LABEL_KEYS } from '~/modules/billing/components/usage/usage-model'
import { useBillingOverviewQuery } from '~/modules/billing/hooks'
import type { BillingQuotaDimension } from '~/modules/billing/types'

import { useHomeFormatters } from '../use-home-data'

const STATUS_BADGE = {
  near: { tone: 'warn', key: 'plan.usage.status.near' },
  reached: { tone: 'bad', key: 'plan.usage.status.reached' },
  over: { tone: 'bad', key: 'plan.usage.status.over' },
} as const

/** The allowance closest to its limit; null when nothing on the plan has one. */
function mostUsedDimension(dimensions: BillingQuotaDimension[]): BillingQuotaDimension | null {
  let best: { dimension: BillingQuotaDimension, ratio: number } | null = null
  for (const dimension of dimensions) {
    if (dimension.limit === null || dimension.limit <= 0) {
      continue
    }
    const ratio = dimension.used / dimension.limit
    if (!best || ratio > best.ratio) {
      best = { dimension, ratio }
    }
  }
  return best?.dimension ?? null
}

/** The most-used limited meter and a link to Plan & usage (board home "Plan"). */
export function PlanPanel() {
  const { t } = useTranslation()
  const format = useHomeFormatters()
  const query = useBillingOverviewQuery()
  const dimension = query.data ? mostUsedDimension(query.data.dimensions) : null
  const state = dimension ? resolveUsageState(dimension) : null
  const badge = state && state.status in STATUS_BADGE ? STATUS_BADGE[state.status as keyof typeof STATUS_BADGE] : null
  const tone: MeterTone = badge ? (badge.tone === 'warn' ? 'warn' : 'bad') : 'neutral'

  return (
    <Panel
      title={t('dashboard.home.plan.title')}
      actions={(
        <Link to="/plan" className="text-accent inline-flex items-center gap-0.5 text-sm font-medium hover:opacity-80">
          {t('dashboard.home.plan.link')}
          <ChevronRight className="size-3.5" />
        </Link>
      )}
      className="px-5 py-4"
    >
      {query.isError ? (
        <Notice
          tone="bad"
          title={t('dashboard.home.plan.error')}
          onRetry={() => void query.refetch()}
          retrying={query.isRefetching}
        />
      ) : !query.data ? (
        <div className="space-y-2" aria-hidden>
          <div className="bg-fill/30 h-3 w-28 animate-pulse rounded-full" />
          <div className="bg-fill/30 h-5 w-32 animate-pulse rounded" />
          <div className="bg-fill/20 h-1.5 w-full animate-pulse rounded-full" />
        </div>
      ) : dimension && state ? (
        <Meter
          bare
          label={t(USAGE_LABEL_KEYS[dimension.reason])}
          badge={badge ? <StatusBadge tone={badge.tone}>{t(badge.key)}</StatusBadge> : null}
          value={format.usage(dimension.used, dimension.unit)}
          limit={t('dashboard.home.plan.of', { limit: format.usage(dimension.limit ?? 0, dimension.unit) })}
          ratio={state.fill ?? 0}
          tone={tone}
        />
      ) : (
        <p className="text-text-secondary text-sm">
          {t('dashboard.home.plan.unlimited', { plan: query.data.applicationPlan.name })}
        </p>
      )}
    </Panel>
  )
}
