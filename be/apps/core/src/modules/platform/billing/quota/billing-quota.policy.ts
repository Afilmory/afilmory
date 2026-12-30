import type { QuotaReason } from './billing-quota.error'

export const QUOTA_WARNING_RATIO = 0.8

export type QuotaUnit = 'bytes' | 'count' | 'megabytes'

export interface QuotaDimension {
  reason: QuotaReason
  used: number
  limit: number | null
  unit: QuotaUnit
  nearingLimit: boolean
}

interface QuotaMeasure {
  limit: number | null
  used: number
}

export interface QuotaUsageInput {
  customDomains: QuotaMeasure
  libraryItems: QuotaMeasure
  monthlyProcess: QuotaMeasure
  storage: QuotaMeasure
}

function toDimension(reason: QuotaReason, unit: QuotaUnit, measure: QuotaMeasure): QuotaDimension {
  const nearingLimit
    = measure.limit !== null && measure.limit > 0 && measure.used / measure.limit >= QUOTA_WARNING_RATIO
  return { reason, used: measure.used, limit: measure.limit, unit, nearingLimit }
}

// `upload_size` and `sync_object_size` are per-file ceilings rather than consumable allowances, so
// they have no running total to warn about and exist only as wall reasons.
export function summarizeQuotas(input: QuotaUsageInput): QuotaDimension[] {
  return [
    toDimension('storage', 'bytes', input.storage),
    toDimension('monthly_process', 'count', input.monthlyProcess),
    toDimension('library_items', 'count', input.libraryItems),
    toDimension('custom_domain', 'count', input.customDomains),
  ]
}

/**
 * The photo count quota bounds what Afilmory hosts. A workspace that brings its own storage
 * (S3, B2, GitHub, ...) owns those bytes, so only the other quotas (monthly processing, upload and
 * sync object size, custom domains) apply to it.
 */
export function resolveLibraryItemLimit(planLimit: number | null, usesManagedStorage: boolean): number | null {
  return usesManagedStorage ? planLimit : null
}
