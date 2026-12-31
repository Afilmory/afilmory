import type { BillingProvider, BillingSubscriptionStatus } from '../billing-domain.types'
import type { QuotaDimension } from '../quota/billing-quota.policy'

export interface BillingOverviewSubscription {
  provider: BillingProvider
  status: BillingSubscriptionStatus
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
}

export interface BillingOverview {
  applicationPlan: { id: string, name: string }
  storagePlan: { id: string, name: string, capacityBytes: number | null } | null
  managedStorageEnabled: boolean
  subscriptionProvider: BillingProvider | null
  /** The newest subscription row in any status; null when the workspace never subscribed. */
  subscription: BillingOverviewSubscription | null
  dimensions: QuotaDimension[]
}
