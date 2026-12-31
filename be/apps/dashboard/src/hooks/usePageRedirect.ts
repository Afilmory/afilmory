import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FetchError } from 'ofetch'
import { useCallback, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useSetAuthUser } from '~/atoms/auth'
import { ROUTE_PATHS } from '~/constants/routes'
import type { SessionResponse } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'
import { signOutBySource } from '~/modules/auth/auth-client'
import { buildTenantDashboardUrl, getTenantSlugFromHost } from '~/modules/auth/utils/domain'

import { decidePageRedirect } from './page-redirect-decision'

const AUTH_FAILURE_STATUSES = new Set([401, 403, 419])
const AUTH_TENANT_NOT_FOUND_ERROR_CODE = 12
const TENANT_NOT_FOUND_ERROR_CODE = 20
const TENANT_MISSING_ERROR_CODES = new Set([AUTH_TENANT_NOT_FOUND_ERROR_CODE, TENANT_NOT_FOUND_ERROR_CODE])
const { LOGIN: DEFAULT_LOGIN_PATH, TENANT_MISSING: TENANT_MISSING_PATH } = ROUTE_PATHS

type BizErrorPayload = { code?: number | string }
type FetchErrorWithPayload = FetchError<BizErrorPayload> & {
  response?: {
    _data?: BizErrorPayload
  }
}

function extractBizErrorCode(error: unknown): number | null {
  if (!(error instanceof FetchError)) {
    return null
  }

  const { data, response } = error as FetchErrorWithPayload
  const payload = data ?? response?._data

  const codeValue = payload?.code
  if (typeof codeValue === 'number') {
    return Number.isFinite(codeValue) ? codeValue : null
  }

  if (typeof codeValue === 'string') {
    const parsed = Number.parseInt(codeValue, 10)
    return Number.isNaN(parsed) ? null : parsed
  }

  return null
}

export function usePageRedirect() {
  const location = useLocation()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setAuthUser = useSetAuthUser()

  const sessionQuery = useQuery<SessionResponse | null>({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: async () => {
      try {
        return await fetchSession()
      }
      catch (error) {
        if (error instanceof FetchError) {
          const status = error.statusCode ?? error.response?.status ?? null
          if (status && AUTH_FAILURE_STATUSES.has(status)) {
            return null
          }
        }
        throw error
      }
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const logout = useCallback(async () => {
    try {
      await signOutBySource()
    }
    catch (error) {
      console.error('Logout error:', error)
    }
    finally {
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, null)
      queryClient.invalidateQueries({ queryKey: AUTH_SESSION_QUERY_KEY })
      setAuthUser(null)
      navigate(DEFAULT_LOGIN_PATH, { replace: true })
    }
  }, [navigate, queryClient, setAuthUser])

  // Sync auth user to atom
  useEffect(() => {
    setAuthUser(sessionQuery.data?.user ?? null)
  }, [sessionQuery.data, setAuthUser])

  useEffect(() => {
    const matchedTenantNotFound = [sessionQuery.error].some((error) => {
      const code = extractBizErrorCode(error)
      return code !== null && TENANT_MISSING_ERROR_CODES.has(code)
    })

    if (!matchedTenantNotFound) {
      return
    }

    queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, null)
    setAuthUser(null)

    if (location.pathname !== TENANT_MISSING_PATH) {
      navigate(TENANT_MISSING_PATH, { replace: true })
    }
  }, [location.pathname, navigate, queryClient, sessionQuery.error, setAuthUser])

  useEffect(() => {
    if (sessionQuery.isPending || sessionQuery.isError) {
      return
    }

    const decision = decidePageRedirect({
      session: sessionQuery.data ?? null,
      pathname: location.pathname,
      currentSlug: getTenantSlugFromHost(window.location.hostname),
    })

    if (decision.type === 'navigate') {
      navigate(decision.to, { replace: true })
      return
    }

    if (decision.type === 'hop') {
      try {
        window.location.replace(buildTenantDashboardUrl(decision.slug, '/'))
      }
      catch (error) {
        console.error('Failed to redirect to tenant workspace', error)
      }
    }
  }, [location.pathname, navigate, sessionQuery.data, sessionQuery.isError, sessionQuery.isPending])

  return {
    sessionQuery,

    logout,
    isAuthenticated: !!sessionQuery.data,
    user: sessionQuery.data?.user,
  }
}
