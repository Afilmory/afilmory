/** What a checkout bought; set on the success URL so the plan page can confirm it on return. */
export type CheckoutKind = 'plan' | 'photo-pack' | 'storage'

export const CHECKOUT_RETURN_PARAM = 'checkout'

const CHECKOUT_KINDS: readonly CheckoutKind[] = ['plan', 'photo-pack', 'storage']

/** Query parameters Creem appends to the success URL. */
const PROVIDER_RETURN_PARAMS = [
  'checkout_id',
  'order_id',
  'customer_id',
  'subscription_id',
  'product_id',
  'request_id',
  'signature',
] as const

export interface CheckoutReturn {
  /** unknown: Creem returned here without a marker we set. */
  kind: CheckoutKind | 'unknown'
}

/** Reads a return from checkout off the page's query string; null for a normal visit. */
export function detectCheckoutReturn(search: string): CheckoutReturn | null {
  const params = new URLSearchParams(search)
  const marker = params.get(CHECKOUT_RETURN_PARAM)
  if (marker !== null) {
    return { kind: CHECKOUT_KINDS.includes(marker as CheckoutKind) ? (marker as CheckoutKind) : 'unknown' }
  }
  return PROVIDER_RETURN_PARAMS.some(key => params.has(key)) ? { kind: 'unknown' } : null
}

/** The query string without the checkout marker and Creem's parameters, so a reload does not confirm twice. */
export function stripCheckoutParams(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(CHECKOUT_RETURN_PARAM)
  for (const key of PROVIDER_RETURN_PARAMS) {
    params.delete(key)
  }
  const rest = params.toString()
  return rest ? `?${rest}` : ''
}

/** The plan page under the dashboard base, marked with what is being bought. */
export function buildCheckoutReturnUrl(input: { origin: string, basename: string, kind: CheckoutKind }): string {
  const base = input.basename.replace(/\/+$/, '')
  return `${input.origin}${base}/plan?${CHECKOUT_RETURN_PARAM}=${input.kind}`
}
