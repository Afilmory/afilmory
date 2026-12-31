import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@afilmory/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronsUpDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import type { SessionWorkspace } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY, fetchSession, switchWorkspace } from '~/modules/auth/api/session'
import { buildTenantDashboardUrl } from '~/modules/auth/utils/domain'

import { WORKSPACE_ROLE_KEYS } from './sidebar-nav'
import { resolveWorkspaceHost } from './workspace-links'

/** Sidebar head: current workspace name + host; with more than one admin workspace it opens a menu that hops to that workspace's dashboard. */
export function WorkspaceSwitcher() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [switching, setSwitching] = useState(false)
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })

  const memberships
    = session?.memberships.filter(
      membership =>
        membership.status === 'active'
        && membership.workspace.status === 'active'
        && (membership.role === 'admin' || membership.role === 'owner'),
    ) ?? []
  const current = session?.requestedMembership ? session.requestedWorkspace : (session?.activeWorkspace ?? null)

  const handleChange = async (tenantId: string) => {
    const target = memberships.find(membership => membership.workspace.id === tenantId)
    if (!target?.workspace.slug || switching || tenantId === current?.id) {
      return
    }

    setSwitching(true)
    try {
      await switchWorkspace(tenantId)
      await queryClient.invalidateQueries({ queryKey: AUTH_SESSION_QUERY_KEY })
      window.location.assign(buildTenantDashboardUrl(target.workspace.slug, '/'))
    }
    catch (error) {
      toast.error(t('nav.workspace.switch-error'), {
        description: error instanceof Error ? error.message : t('nav.workspace.switch-error-description'),
      })
    }
    finally {
      setSwitching(false)
    }
  }

  if (memberships.length <= 1) {
    return (
      <div className="flex items-center gap-2.5 rounded-lg p-2">
        <WorkspaceIdentity workspace={current} />
      </div>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={switching}
          className="hover:bg-fill/30 flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-70"
        >
          <WorkspaceIdentity workspace={current} />
          <ChevronsUpDown className="text-text-tertiary ml-auto size-3.5 shrink-0" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="text-text-tertiary text-xs">{t('nav.workspace.switch')}</DropdownMenuLabel>
        {memberships.map(({ role, workspace }) => (
          <DropdownMenuItem key={workspace.id} onClick={() => void handleChange(workspace.id)}>
            <span className="flex w-full min-w-0 items-center justify-between gap-2">
              <span className="truncate">{workspace.name}</span>
              {workspace.id === current?.id ? (
                <Check className="size-4 shrink-0" />
              ) : (
                <span className="text-text-tertiary shrink-0 text-xs">{t(WORKSPACE_ROLE_KEYS[role])}</span>
              )}
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function WorkspaceIdentity({ workspace }: { workspace: SessionWorkspace | null }) {
  const name = workspace?.name || 'Afilmory'
  const host = resolveWorkspaceHost(workspace?.slug)
  return (
    <>
      <div className="bg-fill-secondary text-text grid size-7 shrink-0 place-items-center rounded-lg text-[13px] font-semibold">
        {name.charAt(0).toUpperCase()}
      </div>
      <div className="min-w-0">
        <div className="text-text truncate text-sm leading-[18px] font-medium">{name}</div>
        {host ? <div className="text-text-tertiary truncate text-xs">{host}</div> : null}
      </div>
    </>
  )
}
