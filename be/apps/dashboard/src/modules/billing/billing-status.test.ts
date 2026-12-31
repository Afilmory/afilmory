import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { describe, it } from 'node:test'

import { buildCheckoutReturnUrl, detectCheckoutReturn, stripCheckoutParams } from './checkout-return'
import { resolveSubscriptionLine } from './subscription-status'
import type { BillingSubscription } from './types'

const END = '2027-01-31T00:00:00.000Z'

function subscription(overrides: Partial<BillingSubscription> = {}): BillingSubscription {
  return { provider: 'creem', status: 'active', currentPeriodEnd: END, cancelAtPeriodEnd: false, ...overrides }
}

describe('subscription status line', () => {
  it('a workspace that never subscribed has no status line', () => {
    assert.equal(resolveSubscriptionLine(null), null)
  })

  it('an active subscription renews on its period end', () => {
    assert.deepEqual(resolveSubscriptionLine(subscription()), { kind: 'renews', date: END, manage: 'portal' })
  })

  it('renewal turned off ends on the period end, whether flagged or scheduled', () => {
    assert.deepEqual(resolveSubscriptionLine(subscription({ cancelAtPeriodEnd: true })), {
      kind: 'ends',
      date: END,
      manage: 'portal',
    })
    assert.equal(resolveSubscriptionLine(subscription({ status: 'cancel_scheduled' }))?.kind, 'ends')
  })

  it('a failed payment reads as retrying, a grace period as grace', () => {
    assert.equal(resolveSubscriptionLine(subscription({ status: 'billing_retry' }))?.kind, 'payment-retrying')
    assert.equal(resolveSubscriptionLine(subscription({ status: 'grace_period' }))?.kind, 'grace-period')
  })

  it('a conflicting subscription still grants the plan, so it reads like an active one', () => {
    assert.equal(resolveSubscriptionLine(subscription({ status: 'conflict' }))?.kind, 'renews')
  })

  it('a pending subscription is still being confirmed', () => {
    assert.equal(resolveSubscriptionLine(subscription({ status: 'pending' }))?.kind, 'pending')
  })

  it('an ended subscription no longer describes the plan', () => {
    assert.equal(resolveSubscriptionLine(subscription({ status: 'expired' })), null)
    assert.equal(resolveSubscriptionLine(subscription({ status: 'revoked' })), null)
  })

  it('App Store subscriptions are managed in iPhone Settings, not the card portal', () => {
    assert.equal(resolveSubscriptionLine(subscription({ provider: 'app_store' }))?.manage, 'app-store')
  })

  it('a missing period end keeps the kind without a date', () => {
    assert.deepEqual(resolveSubscriptionLine(subscription({ currentPeriodEnd: null })), {
      kind: 'renews',
      date: null,
      manage: 'portal',
    })
  })
})

describe('checkout return', () => {
  it('no marker means the page was opened normally', () => {
    assert.equal(detectCheckoutReturn(''), null)
    assert.equal(detectCheckoutReturn('?tab=history'), null)
  })

  it('the marker set on the success URL names what was bought', () => {
    assert.deepEqual(detectCheckoutReturn('?checkout=plan&checkout_id=ch_1'), { kind: 'plan' })
    assert.deepEqual(detectCheckoutReturn('?checkout=photo-pack'), { kind: 'photo-pack' })
    assert.deepEqual(detectCheckoutReturn('?checkout=storage'), { kind: 'storage' })
  })

  it('Creem parameters without a known marker still count as a payment', () => {
    assert.deepEqual(detectCheckoutReturn('?checkout_id=ch_1&order_id=ord_1'), { kind: 'unknown' })
    assert.deepEqual(detectCheckoutReturn('?checkout=bogus'), { kind: 'unknown' })
  })

  it('stripping removes the marker and the provider parameters only', () => {
    assert.equal(
      stripCheckoutParams(
        '?checkout=plan&checkout_id=ch_1&order_id=o&customer_id=c&subscription_id=s&product_id=p&request_id=r&signature=x&tab=history',
      ),
      '?tab=history',
    )
    assert.equal(stripCheckoutParams('?checkout=plan'), '')
  })

  it('the success URL lands on the plan page under the dashboard base with the marker', () => {
    assert.equal(
      buildCheckoutReturnUrl({ origin: 'https://aiko.afilmory.art', basename: '/platform/', kind: 'photo-pack' }),
      'https://aiko.afilmory.art/platform/plan?checkout=photo-pack',
    )
    assert.equal(
      buildCheckoutReturnUrl({ origin: 'http://localhost:1841', basename: '', kind: 'plan' }),
      'http://localhost:1841/plan?checkout=plan',
    )
  })
})
