import type { TenantDomain } from './types'

/** Where a custom domain is on its way to live, in the owner's words. */
export type DomainStage = 'waiting-dns' | 'issuing-certificate' | 'active' | 'disabled'

/** Cloudflare marks the hostname active once the CNAME resolves; the certificate follows. */
export function resolveDomainStage(domain: Pick<TenantDomain, 'status' | 'hostnameStatus' | 'sslStatus'>): DomainStage {
  if (domain.status === 'verified') {
    return 'active'
  }
  if (domain.status === 'disabled') {
    return 'disabled'
  }
  return domain.hostnameStatus === 'active' ? 'issuing-certificate' : 'waiting-dns'
}

/** Check now asks Cloudflare again; a disabled domain recovers the same way a pending one does. */
export function canCheckDomain(stage: DomainStage): boolean {
  return stage !== 'active'
}
