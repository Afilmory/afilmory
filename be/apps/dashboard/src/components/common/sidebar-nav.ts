import type { LucideIcon } from 'lucide-react'
import { ChartColumn, Gauge, Globe, HardDrive, House, Images, MessageSquare, Palette, UserRound } from 'lucide-react'

import { useAuthUserValue } from '~/atoms/auth'
import type { WorkspaceRole } from '~/modules/auth/api/session'
import { useNewCommentsSummary } from '~/modules/comments/hooks'
import { usePhotoSyncConflictsQuery } from '~/modules/photos/hooks'

export type NavItemId
  = 'home' | 'photos' | 'comments' | 'analytics' | 'appearance' | 'domain' | 'plan' | 'storage' | 'account'

export type NavItem = {
  id: NavItemId
  to: string
  labelKey: I18nKeys
  icon: LucideIcon
  end?: boolean
}

export type NavSection = {
  id: string
  labelKey?: I18nKeys
  items: readonly NavItem[]
}

/** A count on a nav item: only for things waiting on the owner (warn = orange, neutral = grey). */
export type NavCount = {
  value: number
  tone: 'warn' | 'neutral'
}

/** Sidebar groups in order (spec "Navigation and routes"); Home has no group. */
export const NAV_SECTIONS: readonly NavSection[] = [
  { id: 'home', items: [{ id: 'home', to: '/', labelKey: 'nav.home', icon: House, end: true }] },
  {
    id: 'content',
    labelKey: 'nav.group.content',
    items: [
      { id: 'photos', to: '/photos', labelKey: 'nav.photos', icon: Images },
      { id: 'comments', to: '/comments', labelKey: 'nav.comments', icon: MessageSquare },
    ],
  },
  {
    id: 'insights',
    labelKey: 'nav.group.insights',
    items: [{ id: 'analytics', to: '/analytics', labelKey: 'nav.analytics', icon: ChartColumn }],
  },
  {
    id: 'site',
    labelKey: 'nav.group.site',
    items: [
      { id: 'appearance', to: '/appearance', labelKey: 'nav.appearance', icon: Palette },
      { id: 'domain', to: '/domain', labelKey: 'nav.domain', icon: Globe },
    ],
  },
  {
    id: 'account',
    labelKey: 'nav.group.account',
    items: [
      { id: 'plan', to: '/plan', labelKey: 'nav.plan', icon: Gauge },
      { id: 'storage', to: '/storage', labelKey: 'nav.storage', icon: HardDrive },
      { id: 'account', to: '/account', labelKey: 'nav.account', icon: UserRound },
    ],
  },
]

export const WORKSPACE_ROLE_KEYS: Record<WorkspaceRole, I18nKeys> = {
  owner: 'nav.role.owner',
  admin: 'nav.role.admin',
  member: 'nav.role.member',
}

/** Counts shown in the sidebar. Photos = photos in conflict (orange); Comments = new since the last visit to Comments (grey). */
export function useNavCounts(): Partial<Record<NavItemId, NavCount>> {
  const user = useAuthUserValue()
  const conflictsQuery = usePhotoSyncConflictsQuery({ enabled: Boolean(user) })
  const { summary: newComments } = useNewCommentsSummary()
  const conflicts = conflictsQuery.data?.length ?? 0
  const counts: Partial<Record<NavItemId, NavCount>> = {}
  if (conflicts > 0) {
    counts.photos = { value: conflicts, tone: 'warn' }
  }
  if (newComments && newComments.count > 0) {
    counts.comments = { value: newComments.count, tone: 'neutral' }
  }
  return counts
}
