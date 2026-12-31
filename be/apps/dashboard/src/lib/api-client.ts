import { $fetch } from 'ofetch'

import { withLanguageHeader } from '~/lib/request-language'

export const coreApiBaseURL = import.meta.env.VITE_APP_CORE_API_URL || '/api'

// A 403 from an action is the caller's to show inline; only the route-permission check
// (useRoutePermission) sends the user to the no-access page.
export const coreApi = $fetch.create({
  baseURL: coreApiBaseURL,
  credentials: 'include',
  onRequest({ options }) {
    options.headers = withLanguageHeader(options.headers)
    options.headers.set('x-afilmory-surface', 'dashboard')
    options.headers.set('x-request-id', crypto.randomUUID())
  },
})
