import { useQuery } from '@tanstack/react-query'

import { resolveGalleryUrl } from '~/components/common/workspace-links'
import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'

/** Gallery root of the current workspace (same source as the sidebar's "View gallery"). */
export function useGalleryUrl(): string {
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })
  const workspace = session?.requestedWorkspace ?? session?.activeWorkspace ?? null
  return resolveGalleryUrl(workspace?.slug)
}

export function buildGalleryPhotoUrl(galleryUrl: string, photoId: string): string {
  return `${galleryUrl.replace(/\/$/, '')}/photos/${encodeURIComponent(photoId)}`
}
