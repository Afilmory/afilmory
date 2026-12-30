import { coreApi } from '~/lib/api-client'
import { camelCaseKeys } from '~/lib/case'

import type { BillingOverview, BillingPlanResponse } from './types'

export async function getCurrentBillingPlan(): Promise<BillingPlanResponse> {
  const response = await coreApi<BillingPlanResponse>('/billing/plan')
  return camelCaseKeys<BillingPlanResponse>(response)
}

export async function getBillingOverview(): Promise<BillingOverview> {
  const response = await coreApi<BillingOverview>('/billing/overview')
  return camelCaseKeys<BillingOverview>(response)
}
