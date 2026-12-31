import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { parseServerDate } from '~/lib/server-date'
import { useWorkspaceRole } from '~/modules/auth/hooks/useWorkspaceRole'
import { createUsageValueFormatter } from '~/modules/billing/components/usage/usage-model'
import { useBillingOverviewQuery } from '~/modules/billing/hooks'
import { useContentReportsQuery, useNewCommentsSummary } from '~/modules/comments/hooks'
import { usePhotoSyncConflictsQuery } from '~/modules/photos/hooks'
import { useTenantDomainsQuery } from '~/modules/site-settings/hooks'

import type { NeedsYouInput } from './needs-you'
import { buildNeedsYou } from './needs-you'
import type { NeedsYouFormatters } from './needs-you-copy'
import { selectNeedsYouSources } from './needs-you-sources'

/** Formatters in the UI language for Home (spec D20). */
export function useHomeFormatters(): NeedsYouFormatters {
  const { i18n } = useTranslation()
  const locale = i18n.language || 'en'
  return useMemo(() => {
    const numberFormat = new Intl.NumberFormat(locale)
    const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
    const dateFormat = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' })
    const fullDateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
    const usage = createUsageValueFormatter(numberFormat)
    const thisYear = new Date().getFullYear()
    const date = (iso: string) => {
      const value = parseServerDate(iso)
      if (Number.isNaN(value.getTime())) {
        return iso
      }
      return value.getFullYear() === thisYear ? dateFormat.format(value) : fullDateFormat.format(value)
    }
    return {
      number: value => numberFormat.format(value),
      usage,
      percent: ratio => percentFormat.format(ratio),
      date,
    }
  }, [locale])
}

/** Every source of the "Needs you" panel, built into rows; `failed` when a source could not be read. */
export function useNeedsYou() {
  const enabled = selectNeedsYouSources(useWorkspaceRole())
  const conflictsQuery = usePhotoSyncConflictsQuery()
  // Billing is owner-only; an admin would get a 403 that never clears, so the source is skipped.
  const overviewQuery = useBillingOverviewQuery({ enabled: enabled.billing })
  const domainsQuery = useTenantDomainsQuery()
  const reportsQuery = useContentReportsQuery()
  const { summary: newComments, query: newCommentsQuery } = useNewCommentsSummary()

  const input = useMemo<NeedsYouInput>(
    () => ({
      conflicts: conflictsQuery.data?.map(conflict => ({ type: conflict.payload?.type })),
      usage: overviewQuery.data
        ? { planName: overviewQuery.data.applicationPlan.name, dimensions: overviewQuery.data.dimensions }
        : undefined,
      subscription: overviewQuery.data ? overviewQuery.data.subscription : undefined,
      domains: domainsQuery.data?.domains,
      pendingReports: reportsQuery.data?.reports.length,
      newComments,
    }),
    [conflictsQuery.data, overviewQuery.data, domainsQuery.data, reportsQuery.data, newComments],
  )
  const result = useMemo(() => buildNeedsYou(input), [input])

  const sources = [conflictsQuery, overviewQuery, domainsQuery, reportsQuery, newCommentsQuery]
  const failedSources = sources.filter(query => query.isError)
  // A disabled query (no "since" yet) is pending but idle; it is not loading.
  const loading = sources.some(query => query.isPending && query.fetchStatus !== 'idle')

  return {
    ...result,
    loading,
    failed: failedSources.length > 0,
    retrying: failedSources.some(query => query.isRefetching),
    retry: () => {
      for (const query of failedSources) {
        void query.refetch()
      }
    },
  }
}
