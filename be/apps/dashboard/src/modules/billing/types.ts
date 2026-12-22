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

export interface BillingPlanResponse {
  plan: BillingPlanSummary
  availablePlans: BillingPlanSummary[]
}
