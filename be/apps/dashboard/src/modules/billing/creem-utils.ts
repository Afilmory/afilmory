import type { CheckoutKind } from './checkout-return'
import { buildCheckoutReturnUrl } from './checkout-return'

/** Checkout returns to the plan page, marked with what was bought, so it can confirm the change. */
export function buildCheckoutSuccessUrl(tenantSlug: string | null, kind: CheckoutKind): string {
  const { origin, protocol, hostname, port } = window.location
  const basename = (Reflect.get(window, '__AFILMORY_DASHBOARD_BASENAME__') as string | undefined) ?? ''
  const defaultUrl = buildCheckoutReturnUrl({ origin, basename, kind })
  const isLocalSubdomain = hostname !== 'localhost' && hostname.endsWith('.localhost')

  if (!isLocalSubdomain) {
    return defaultUrl
  }

  const redirectOrigin = `${protocol}//localhost${port ? `:${port}` : ''}`
  const redirectUrl = new URL('/creem-redirect.html', redirectOrigin)
  redirectUrl.searchParams.set('redirect', defaultUrl)
  if (tenantSlug) {
    redirectUrl.searchParams.set('tenant', tenantSlug)
  }
  return redirectUrl.toString()
}
