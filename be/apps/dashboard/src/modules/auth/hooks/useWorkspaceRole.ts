import { useQuery } from '@tanstack/react-query'

import { AUTH_SESSION_QUERY_KEY, fetchSession } from '../api/session'
import { canReadBilling, workspaceRoleOf } from '../workspace-role'

/** The role from the cached session (same query the shell uses). */
export function useWorkspaceRole() {
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })
  return workspaceRoleOf(session)
}

/** Whether billing calls are allowed for this user; non-owners get 403 from every billing endpoint. */
export function useCanReadBilling() {
  return canReadBilling(useWorkspaceRole())
}
