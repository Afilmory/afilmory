import type { BillingSubscription } from './types'

/** What the plan heading says about the subscription ("renews Jan 31", "ends Jan 31", …). */
export type SubscriptionLineKind = 'renews' | 'ends' | 'payment-retrying' | 'grace-period' | 'pending'

/** Where the owner changes the subscription: the Creem card portal, or iPhone Settings for App Store ones. */
export type SubscriptionManage = 'portal' | 'app-store'

export interface SubscriptionLine {
  kind: SubscriptionLineKind
  /** ISO end of the current period; null when the provider did not report one. */
  date: string | null
  manage: SubscriptionManage
}

/** The status line for the plan panel; null when there is no subscription that still describes the plan. */
export function resolveSubscriptionLine(subscription: BillingSubscription | null): SubscriptionLine | null {
  if (!subscription) {
    return null
  }
  const kind = resolveKind(subscription)
  if (!kind) {
    return null
  }
  return {
    kind,
    date: subscription.currentPeriodEnd ?? null,
    manage: subscription.provider === 'app_store' ? 'app-store' : 'portal',
  }
}

function resolveKind(subscription: BillingSubscription): SubscriptionLineKind | null {
  switch (subscription.status) {
    case 'active':
    case 'conflict': {
      // A conflicting row still grants the plan (billing entitlement policy), so it reads like an active one.
      return subscription.cancelAtPeriodEnd ? 'ends' : 'renews'
    }
    case 'cancel_scheduled': {
      return 'ends'
    }
    case 'billing_retry': {
      return 'payment-retrying'
    }
    case 'grace_period': {
      return 'grace-period'
    }
    case 'pending': {
      return 'pending'
    }
    default: {
      // expired / revoked: the plan is back to its fallback and the old subscription no longer describes it.
      return null
    }
  }
}
