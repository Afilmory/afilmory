import type { BillingPlanDefinition, BillingPlanId } from './billing-plan.types'

export const BILLING_PLAN_IDS: readonly BillingPlanId[] = ['free', 'pro', 'friend']

export const BILLING_PLAN_DEFINITIONS: Record<BillingPlanId, BillingPlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    description: '使用 Afilmory 子域名创建并发布个人图库。',
    includedStorageBytes: 0,
    quotas: {
      customDomainLimit: 0,
      monthlyAssetProcessLimit: 60,
      libraryItemLimit: 30,
      maxUploadSizeMb: 5,
      maxSyncObjectSizeMb: 5,
    },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    description: '保留原图，使用自己的域名，并去掉画廊里的 Afilmory 署名。',
    includedStorageBytes: 10 * 1024 * 1024 * 1024,
    quotas: {
      customDomainLimit: 1,
      monthlyAssetProcessLimit: 1000,
      libraryItemLimit: 1000,
      maxUploadSizeMb: 50,
      maxSyncObjectSizeMb: 50,
    },
  },
  friend: {
    id: 'friend',
    name: 'Friend',
    description: '内部使用的好友方案，没有任何限制，仅超级管理员可设置。',
    includedStorageBytes: null,
    quotas: {
      customDomainLimit: null,
      monthlyAssetProcessLimit: null,
      libraryItemLimit: null,
      maxUploadSizeMb: null,
      maxSyncObjectSizeMb: null,
    },
  },
}

export const BILLING_PLAN_OVERRIDES_SETTING_KEY = 'system.billing.planOverrides'
export const BILLING_PLAN_PRODUCTS_SETTING_KEY = 'system.billing.planProducts'
export const BILLING_PLAN_PRICING_SETTING_KEY = 'system.billing.planPricing'
