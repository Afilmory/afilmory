import { useLoaderData } from 'react-router'

import { workspaceAvailability } from '~/hooks/page-redirect-decision'
import { fetchSession } from '~/modules/auth/api/session'
import { RegistrationWizard } from '~/modules/auth/components/RegistrationWizard'
import { RegistrationBlockedNotice } from '~/modules/welcome/components/RegistrationBlockedNotice'
import { TenantInactiveNotice } from '~/modules/welcome/components/TenantInactiveNotice'
import { TenantSuspendedStandalone } from '~/modules/welcome/components/TenantSuspendedStandalone'

type WelcomeLoaderData = {
  workspace: 'registered' | 'suspended' | 'inactive' | null
  tenantSlug: string | null
}

export function Component() {
  const { workspace, tenantSlug } = useLoaderData<WelcomeLoaderData>()

  // A workspace that exists but cannot be used is explained, never offered to register again.
  if (workspace === 'suspended') {
    return <TenantSuspendedStandalone />
  }
  if (workspace === 'inactive') {
    return <TenantInactiveNotice />
  }
  if (workspace === 'registered') {
    return <RegistrationBlockedNotice tenantSlug={tenantSlug} />
  }

  return <RegistrationWizard />
}

// React Router requires route loaders to be exported from the route module.
// eslint-disable-next-line react-refresh/only-export-components
export async function loader(): Promise<WelcomeLoaderData> {
  try {
    const session = await fetchSession()
    const requested = session?.requestedWorkspace ?? null
    const availability = workspaceAvailability(requested)
    if (requested && availability !== 'pending') {
      return {
        workspace: availability === 'suspended' || availability === 'inactive' ? availability : 'registered',
        tenantSlug: requested.slug ?? null,
      }
    }
  }
  catch {
    // Ignore session fetch failures and allow onboarding flow to continue; page logic handles unauthenticated cases.
  }

  return {
    workspace: null,
    tenantSlug: null,
  }
}
