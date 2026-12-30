import { useQuery } from '@tanstack/react-query'

import { getBillingOverview, getCurrentBillingPlan } from './api'

export const BILLING_PLAN_QUERY_KEY = ['billing', 'plan'] as const
export const BILLING_OVERVIEW_QUERY_KEY = ['billing', 'overview'] as const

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
