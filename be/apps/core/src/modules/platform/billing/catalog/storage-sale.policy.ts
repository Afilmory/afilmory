import type { BillingPlanId } from '../plan/billing-plan.types'

export type StorageSaleBlock = 'requires_pro' | 'unavailable'

/** Why a workspace may not buy a storage product now. What it already bought is unaffected. */
export function getStorageSaleBlock(
  planId: BillingPlanId,
  definition: { isActive?: boolean } | null | undefined,
): StorageSaleBlock | null {
  if (!definition || definition.isActive === false) {
    return 'unavailable'
  }
  return planId === 'free' ? 'requires_pro' : null
}

export function describeStorageSaleBlock(block: StorageSaleBlock): string {
  return block === 'requires_pro' ? '加量包仅限 Pro 画廊购买，请先升级到 Pro。' : '该方案已停止销售。'
}
