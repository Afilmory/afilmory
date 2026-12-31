import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FetchError } from 'ofetch'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { useSetAuthUser } from '~/atoms/auth'
import { ROUTE_PATHS } from '~/constants/routes'
import { decidePageRedirect } from '~/hooks/page-redirect-decision'
import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'
import { buildRootTenantUrl, buildTenantDashboardUrl, getTenantSlugFromHost } from '~/modules/auth/utils/domain'

import { signInAuth } from '../auth-client'

export interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
  requireRootDomain?: boolean
}

export function useLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const setAuthUser = useSetAuthUser()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loginMutation = useMutation({
    mutationFn: async (data: LoginRequest) => {
      if (data.requireRootDomain) {
        const slug = getTenantSlugFromHost(window.location.hostname)
        if (slug !== 'root') {
          const rootUrl = buildRootTenantUrl('/root-login')
          window.location.replace(rootUrl)
          throw new Error('Please use the root portal for superadmin login.')
        }
      }

      const rememberMe = data.rememberMe ?? true

      await signInAuth.email({
        email: data.email,
        password: data.password,
        rememberMe,
      })

      const session = await queryClient.fetchQuery({
        queryKey: AUTH_SESSION_QUERY_KEY,
        queryFn: fetchSession,
      })
      if (!session) {
        throw new Error('Sign-in completed without an active session.')
      }
      return session
    },
    onSuccess: (session) => {
      // Update cache and atom
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session)
      setAuthUser(session.user)
      setErrorMessage(null)

      const decision = decidePageRedirect({
        session,
        pathname: location.pathname,
        currentSlug: getTenantSlugFromHost(window.location.hostname),
      })

      if (decision.type === 'hop') {
        try {
          window.location.replace(buildTenantDashboardUrl(decision.slug, '/'))
          return
        }
        catch (redirectError) {
          console.error('Failed to redirect to the active workspace after login:', redirectError)
          navigate(ROUTE_PATHS.WELCOME, { replace: true })
          return
        }
      }

      navigate(decision.type === 'navigate' ? decision.to : ROUTE_PATHS.DEFAULT_AUTHENTICATED, { replace: true })
    },
    onError: (error: Error) => {
      if (error instanceof FetchError) {
        const status = error.statusCode ?? error.response?.status
        const serverMessage = (error.data as { message?: string } | undefined)?.message
        switch (status) {
          case 401: {
            setErrorMessage(serverMessage || 'Invalid email or password')
            break
          }
          case 403: {
            setErrorMessage(serverMessage || 'Access denied')
            break
          }
          case 429: {
            setErrorMessage('Too many attempts. Please try again later')
            break
          }
          default: {
            setErrorMessage(serverMessage || error.message || 'Login failed. Please try again')
          }
        }
      }
      else {
        console.error('error', error)
        setErrorMessage('An unexpected error occurred. Please try again')
      }
    },
  })

  const clearError = () => setErrorMessage(null)

  return {
    login: loginMutation.mutate,
    isLoading: loginMutation.isPending,
    error: errorMessage,
    clearError,
  }
}
