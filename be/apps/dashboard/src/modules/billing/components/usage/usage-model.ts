import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import type { BillingQuotaDimension, BillingQuotaReason } from '../../types'

/** Hosted things first (bytes, photos), then the monthly allowance, then add-ons. */
const DIMENSION_ORDER: BillingQuotaReason[] = ['storage', 'library_items', 'monthly_process', 'custom_domain']

export const USAGE_LABEL_KEYS = {
  storage: 'plan.usage.dimension.storage',
  library_items: 'plan.usage.dimension.library-items',
  monthly_process: 'plan.usage.dimension.monthly-process',
  custom_domain: 'plan.usage.dimension.custom-domain',
} as const satisfies Record<BillingQuotaReason, I18nKeys>

export type UsageStatus = 'normal' | 'near' | 'reached' | 'over' | 'unlimited' | 'not-included'

export interface UsageState {
  status: UsageStatus
  /** 0...1 share of the limit the bar fills; null when there is no bar to draw. */
  fill: number | null
  /** used / limit, unclamped; null when unlimited or the limit is 0. */
  ratio: number | null
}

export function sortDimensions(dimensions: BillingQuotaDimension[]): BillingQuotaDimension[] {
  return DIMENSION_ORDER.flatMap(reason => dimensions.filter(dimension => dimension.reason === reason))
}

export function resolveUsageState(dimension: BillingQuotaDimension): UsageState {
  const { used, limit } = dimension
  if (limit === null) {
    return { status: 'unlimited', fill: null, ratio: null }
  }
  if (limit <= 0) {
    return used > 0 ? { status: 'over', fill: 1, ratio: null } : { status: 'not-included', fill: 0, ratio: null }
  }
  const ratio = used / limit
  const fill = Math.min(1, Math.max(0, ratio))
  if (used > limit) {
    return { status: 'over', fill, ratio }
  }
  if (used >= limit) {
    return { status: 'reached', fill, ratio }
  }
  return { status: dimension.nearingLimit ? 'near' : 'normal', fill, ratio }
}

export type UsageTone = 'neutral' | 'warning' | 'critical'

export function usageTone(status: UsageStatus): UsageTone {
  if (status === 'reached' || status === 'over') {
    return 'critical'
  }
  if (status === 'near') {
    return 'warning'
  }
  return 'neutral'
}

export const TONE_BAR_CLASS: Record<UsageTone, string> = {
  neutral: 'bg-accent',
  warning: 'bg-orange',
  critical: 'bg-red',
}

export const TONE_TEXT_CLASS: Record<UsageTone, string> = {
  neutral: 'text-text',
  warning: 'text-orange',
  critical: 'text-red',
}

function toBytes(value: number, unit: BillingQuotaDimension['unit']): number {
  return unit === 'megabytes' ? value * 1024 * 1024 : value
}

export function createUsageValueFormatter(numberFormatter: Intl.NumberFormat) {
  return (value: number, unit: BillingQuotaDimension['unit']) => {
    if (unit === 'count') {
      return numberFormatter.format(value)
    }
    const bytes = toBytes(value, unit)
    // formatBytes reads 0 as an unknown file size; for usage 0 is a real amount.
    return bytes > 0 ? formatBytes(bytes) : '0 B'
  }
}

/** Grid columns that keep one row of meters whether storage is shown or not. */
export function usageGridClass(count: number): string {
  return count >= 4 ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'
}

/** Monthly processing counts from the start of each UTC month. */
export function nextUtcMonthStart(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
}
