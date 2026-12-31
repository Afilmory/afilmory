import { buildTenantUrl } from '~/modules/auth/utils/domain'

/** The public gallery root of a workspace; the current host's root when the slug cannot be turned into a host. */
export function resolveGalleryUrl(slug: string | null | undefined): string {
  if (!slug) {
    return '/'
  }
  try {
    return buildTenantUrl(slug, '/')
  }
  catch {
    return '/'
  }
}

/** "slug.example.com" for the sidebar head, or null when it cannot be resolved. */
export function resolveWorkspaceHost(slug: string | null | undefined): string | null {
  const url = resolveGalleryUrl(slug)
  if (url === '/') {
    return null
  }
  return url.replace(/^[a-z]+:\/\//i, '').replace(/\/$/, '')
}
