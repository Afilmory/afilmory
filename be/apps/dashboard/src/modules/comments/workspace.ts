import { useQuery } from '@tanstack/react-query'

import type { SessionWorkspace } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'
import { buildTenantUrl } from '~/modules/auth/utils/domain'

/** The workspace the dashboard is showing (the one in the host, else the active one). */
export function useCurrentWorkspace(): SessionWorkspace | null {
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })
  return session?.requestedWorkspace ?? session?.activeWorkspace ?? null
}

/** A photo's page on the workspace's public gallery; the current host's gallery when the slug has no host. */
export function galleryPhotoUrl(slug: string | null | undefined, photoId: string): string {
  const path = `/photos/${encodeURIComponent(photoId)}`
  if (!slug) {
    return path
  }
  try {
    return buildTenantUrl(slug, path)
  }
  catch {
    return path
  }
}
