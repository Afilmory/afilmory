import { coreApi } from '~/lib/api-client'
import { camelCaseKeys } from '~/lib/case'

import type { BillingOverview, BillingPlanResponse, BillingUsageResponse } from './types'

export async function getCurrentBillingPlan(): Promise<BillingPlanResponse> {
  const response = await coreApi<BillingPlanResponse>('/billing/plan')
  return camelCaseKeys<BillingPlanResponse>(response)
}

export async function getBillingOverview(): Promise<BillingOverview> {
  const response = await coreApi<BillingOverview>('/billing/overview')
  return camelCaseKeys<BillingOverview>(response)
}

/** Billing usage events, newest first (GET /billing/usage). */
export async function getBillingUsage(limit: number): Promise<BillingUsageResponse> {
  const response = await coreApi<BillingUsageResponse>('/billing/usage', { method: 'GET', query: { limit } })
  return camelCaseKeys<BillingUsageResponse>(response)
}
