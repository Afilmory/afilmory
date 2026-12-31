import { useQuery, useQueryClient } from '@tanstack/react-query'

import type { SessionResponse } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY } from '~/modules/auth/api/session'

import { getBillingOverview, getBillingUsage, getCurrentBillingPlan } from './api'

export const BILLING_QUERY_KEY = ['billing'] as const
export const BILLING_PLAN_QUERY_KEY = ['billing', 'plan'] as const
export const BILLING_OVERVIEW_QUERY_KEY = ['billing', 'overview'] as const
export const BILLING_USAGE_QUERY_KEY = ['billing', 'usage'] as const

export function useTenantPlanQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: BILLING_PLAN_QUERY_KEY,
    queryFn: getCurrentBillingPlan,
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  })
}

export function useBillingOverviewQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: BILLING_OVERVIEW_QUERY_KEY,
    queryFn: getBillingOverview,
    enabled: options?.enabled ?? true,
    staleTime: 30 * 1000,
  })
}

export function useBillingUsageQuery(limit = 20) {
  return useQuery({
    queryKey: [...BILLING_USAGE_QUERY_KEY, limit],
    queryFn: () => getBillingUsage(limit),
    staleTime: 30 * 1000,
  })
}

/** Ids the checkout and portal calls need, read from the cached session. */
export function useBillingSession() {
  const queryClient = useQueryClient()
  const session = queryClient.getQueryData<SessionResponse | null>(AUTH_SESSION_QUERY_KEY) ?? null
  return {
    tenantId: session?.requestedWorkspace?.id ?? null,
    tenantSlug: session?.requestedWorkspace?.slug ?? null,
    creemCustomerId: session?.user?.creemCustomerId ?? null,
  }
}
