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
  dimensions: BillingQuotaDimension[]
}

export interface BillingPlanResponse {
  plan: BillingPlanSummary
  availablePlans: BillingPlanSummary[]
}
