export interface BillingPlanQuota {
  customDomainLimit: number | null
  monthlyAssetProcessLimit: number | null
  libraryItemLimit: number | null
  maxUploadSizeMb: number | null
  maxSyncObjectSizeMb: number | null
}

export interface BillingPlanSummary {
  planId: string
  name: string
  description: string
  quotas: BillingPlanQuota
  /** Managed storage the plan starts with. null is unlimited; absent when the platform offers none. */
  storageBytes?: number | null
  pricing?: {
    monthlyPrice: number | null
    currency: string | null
  }
  payment?: {
    appStoreProductId?: string | null
    creemProductId?: string | null
  }
}

export type BillingQuotaReason = 'storage' | 'monthly_process' | 'library_items' | 'custom_domain'

/** One consumable allowance of the workspace. `limit` null is unlimited. */
export interface BillingQuotaDimension {
  reason: BillingQuotaReason
  used: number
  limit: number | null
  unit: 'bytes' | 'count' | 'megabytes'
  nearingLimit: boolean
}

/**
 * GET /billing/overview. `storage` is only among the dimensions while the workspace's photos live
 * on managed storage; `library_items` has no limit for a workspace on its own storage.
 */
export interface BillingOverview {
  applicationPlan: { id: string, name: string }
  storagePlan: { id: string, name: string, capacityBytes: number | null } | null
  managedStorageEnabled: boolean
  subscriptionProvider: string | null
  /** The newest subscription row in any status; null when the workspace never subscribed. */
  subscription: BillingSubscription | null
  dimensions: BillingQuotaDimension[]
}

export type BillingProvider = 'app_store' | 'creem'

export type BillingSubscriptionStatus
  = 'active' | 'billing_retry' | 'cancel_scheduled' | 'conflict' | 'expired' | 'grace_period' | 'pending' | 'revoked'

export interface BillingSubscription {
  provider: BillingProvider
  status: BillingSubscriptionStatus
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
}

export type BillingUsageEventType = 'photo.asset.created' | 'photo.asset.deleted' | 'data.sync.completed'

/** One row of GET /billing/usage, newest first. */
export interface BillingUsageEvent {
  id: string
  eventType: BillingUsageEventType
  quantity: number
  unit: 'count' | 'byte'
  metadata: Record<string, unknown> | null
  occurredAt: string
}

export interface BillingUsageResponse {
  events: BillingUsageEvent[]
}

export interface BillingPlanResponse {
  plan: BillingPlanSummary
  availablePlans: BillingPlanSummary[]
}
