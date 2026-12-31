// Relative imports: this module is loaded by `tsx --test` from the repo root, where `~/` does not resolve.
import { PUBLIC_ROUTES, ROUTE_PATHS } from '../constants/routes'
import type { SessionResponse, SessionWorkspace } from '../modules/auth/api/session'

export type WorkspaceAvailability = 'pending' | 'active' | 'inactive' | 'suspended'

export type RedirectSession = Pick<
  SessionResponse,
  'activeWorkspace' | 'requestedWorkspace' | 'requestedMembership'
> & {
  user: { role?: string | null }
}

export type PageRedirectDecision
  = | { type: 'stay' }
    | { type: 'navigate', to: string }
  /** Full-page load onto another workspace host's dashboard. */
    | { type: 'hop', slug: string }

type WorkspaceLike = Pick<SessionWorkspace, 'status'> & { banned?: boolean | null }

const STAY: PageRedirectDecision = { type: 'stay' }

export function workspaceAvailability(workspace: WorkspaceLike | null | undefined): WorkspaceAvailability | null {
  if (!workspace) {
    return null
  }
  if (workspace.banned || workspace.status === 'suspended') {
    return 'suspended'
  }
  if (workspace.status === 'pending' || workspace.status === 'inactive' || workspace.status === 'active') {
    return workspace.status
  }
  return null
}

const UNAVAILABLE_PAGES: Partial<Record<WorkspaceAvailability, string>> = {
  suspended: ROUTE_PATHS.TENANT_SUSPENDED,
  inactive: ROUTE_PATHS.TENANT_INACTIVE,
}

/** The page that explains why the workspace cannot be used, or null when it can. */
export function unavailableWorkspacePage(workspace: WorkspaceLike | null | undefined): string | null {
  const availability = workspaceAvailability(workspace)
  return availability ? (UNAVAILABLE_PAGES[availability] ?? null) : null
}

function navigateUnlessThere(pathname: string, to: string): PageRedirectDecision {
  return pathname === to ? STAY : { type: 'navigate', to }
}

/**
 * Where the dashboard sends a visitor, from the session and the page they are on.
 * The workspace the host names wins; without one, the session's active workspace decides.
 */
export function decidePageRedirect({
  session,
  pathname,
  currentSlug,
}: {
  session: RedirectSession | null
  pathname: string
  currentSlug: string | null
}): PageRedirectDecision {
  if (!session) {
    return PUBLIC_ROUTES.has(pathname) ? STAY : { type: 'navigate', to: ROUTE_PATHS.LOGIN }
  }

  const isOnSuperAdminPage = pathname.startsWith(ROUTE_PATHS.SUPERADMIN_ROOT)
  if (session.user.role === 'superadmin') {
    return isOnSuperAdminPage ? STAY : { type: 'navigate', to: ROUTE_PATHS.SUPERADMIN_DEFAULT }
  }

  const { requestedWorkspace, requestedMembership, activeWorkspace } = session
  const isOnLoginPage = pathname === ROUTE_PATHS.LOGIN || pathname === ROUTE_PATHS.ROOT_LOGIN

  const unavailablePage = unavailableWorkspacePage(requestedWorkspace ?? activeWorkspace)
  if (unavailablePage) {
    return navigateUnlessThere(pathname, unavailablePage)
  }

  if (!requestedWorkspace) {
    if (activeWorkspace?.slug && activeWorkspace.slug !== currentSlug) {
      return { type: 'hop', slug: activeWorkspace.slug }
    }
    if (isOnLoginPage) {
      return { type: 'navigate', to: activeWorkspace ? ROUTE_PATHS.DEFAULT_AUTHENTICATED : ROUTE_PATHS.WELCOME }
    }
  }

  const isOnWelcomePage = pathname === ROUTE_PATHS.WELCOME
  if (workspaceAvailability(requestedWorkspace) === 'pending') {
    return navigateUnlessThere(pathname, ROUTE_PATHS.WELCOME)
  }

  const canManageRequestedWorkspace
    = requestedMembership?.status === 'active'
      && (requestedMembership.role === 'admin' || requestedMembership.role === 'owner')
  if (requestedWorkspace && !canManageRequestedWorkspace && (isOnLoginPage || !PUBLIC_ROUTES.has(pathname))) {
    return { type: 'navigate', to: ROUTE_PATHS.NO_ACCESS }
  }

  const isOnUnavailablePage = pathname === ROUTE_PATHS.TENANT_SUSPENDED || pathname === ROUTE_PATHS.TENANT_INACTIVE
  if (isOnWelcomePage || isOnUnavailablePage || isOnSuperAdminPage || isOnLoginPage) {
    return { type: 'navigate', to: ROUTE_PATHS.DEFAULT_AUTHENTICATED }
  }

  return STAY
}
