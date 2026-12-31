import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Prompt,
} from '@afilmory/ui'
import { useQuery } from '@tanstack/react-query'
import { Check, LogOut } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { currentSupportedLanguages } from '~/@types/constants'
import { useAuthUserValue } from '~/atoms/auth'
import { usePageRedirect } from '~/hooks/usePageRedirect'
import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'
import { useCanReadBilling } from '~/modules/auth/hooks/useWorkspaceRole'
import { useTenantPlanQuery } from '~/modules/billing'
import { cancelPhotoUpload } from '~/modules/photos/components/library/photo-upload/upload-job-store'
import { LEAVE_MESSAGE_KEYS } from '~/modules/photos/components/tray/photo-tasks-leave'
import { usePhotoTasksLeaveReason } from '~/modules/photos/components/tray/use-photo-tasks-leave'

import { WORKSPACE_ROLE_KEYS } from './sidebar-nav'

const LANGUAGE_NAMES: Record<string, string> = {
  'en': 'English',
  'zh-CN': '简体中文',
}

/** Sidebar footer: avatar, name and "role · plan"; opens a menu with the language choice and log out. */
export function UserMenu() {
  const { t, i18n } = useTranslation()
  const user = useAuthUserValue()
  const { logout } = usePageRedirect()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const leaveReason = usePhotoTasksLeaveReason()
  const canReadBilling = useCanReadBilling()
  const planQuery = useTenantPlanQuery({ enabled: Boolean(user) && canReadBilling })
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })

  if (!user) {
    return null
  }

  const displayName = user.name || user.email
  const role = session?.requestedMembership?.role
  const planLabel = planQuery.data?.plan?.name ?? null
  const subtitle = [role ? t(WORKSPACE_ROLE_KEYS[role]) : null, planLabel].filter(Boolean).join(' · ')
  const currentLanguage = i18n.resolvedLanguage || i18n.language || 'en'

  const runLogout = async () => {
    if (isLoggingOut) {
      return
    }
    setIsLoggingOut(true)
    try {
      await logout()
    }
    catch (error) {
      console.error('Logout failed:', error)
      setIsLoggingOut(false)
    }
  }

  // Same guard as closing the tab: logging out mid-upload or mid-import stops it, so ask first.
  const handleLogout = () => {
    if (!leaveReason) {
      void runLogout()
      return
    }
    Prompt.prompt({
      title: t('nav.user-menu.log-out-confirm.title'),
      description: t(LEAVE_MESSAGE_KEYS[leaveReason]),
      variant: 'danger',
      onConfirmText: t('nav.user-menu.log-out'),
      onCancelText: t('nav.user-menu.log-out-confirm.cancel'),
      onConfirm: async () => {
        if (leaveReason === 'upload') {
          cancelPhotoUpload()
        }
        await runLogout()
      },
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="hover:bg-fill/30 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {user.image ? (
            <img src={user.image} alt={displayName} className="size-[26px] shrink-0 rounded-full object-cover" />
          ) : (
            <span className="bg-fill-tertiary text-text grid size-[26px] shrink-0 place-items-center rounded-full text-xs">
              {displayName.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="min-w-0">
            <span className="text-text block truncate text-sm leading-4 font-medium">{displayName}</span>
            {subtitle ? <span className="text-text-tertiary block truncate text-xs">{subtitle}</span> : null}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-56">
        <DropdownMenuLabel>
          <span className="flex flex-col gap-0.5">
            <span className="text-text truncate text-sm font-medium">{displayName}</span>
            <span className="text-text-tertiary truncate text-xs">{user.email}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-text-tertiary text-xs">{t('common.language')}</DropdownMenuLabel>
        {currentSupportedLanguages.map(language => (
          <DropdownMenuItem key={language} onClick={() => void i18n.changeLanguage(language)}>
            <span className="flex w-full items-center justify-between">
              {LANGUAGE_NAMES[language] ?? language}
              {currentLanguage === language ? <Check className="ml-2 size-4" /> : null}
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} disabled={isLoggingOut} icon={<LogOut className="text-red size-4" />}>
          <span className="text-red">{isLoggingOut ? t('nav.user-menu.logging-out') : t('nav.user-menu.log-out')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
