import { clsxm } from '@afilmory/utils'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'

import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'

import type { NavCount, NavItem } from './sidebar-nav'
import { NAV_SECTIONS, useNavCounts } from './sidebar-nav'
import { UserMenu } from './UserMenu'
import { resolveGalleryUrl } from './workspace-links'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'

const ITEM_CLASS
  = 'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'

type SidebarProps = {
  className?: string
  /** Called after a nav link is followed (the drawer closes itself with it). */
  onNavigate?: () => void
}

/** Tenant navigation (240px): workspace switcher, grouped routes with counts, "View gallery" and the user menu. */
export function Sidebar({ className, onNavigate }: SidebarProps) {
  const { t } = useTranslation()
  const counts = useNavCounts()

  return (
    <aside className={clsxm('flex h-full w-60 shrink-0 flex-col px-2.5 py-3', className)}>
      <WorkspaceSwitcher />
      <nav className="mt-2.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {NAV_SECTIONS.map(section => (
          <Fragment key={section.id}>
            {section.labelKey ? (
              <div className="text-text-tertiary px-2.5 pt-3.5 pb-1 text-[11px] leading-4 font-medium tracking-[0.04em] uppercase">
                {t(section.labelKey)}
              </div>
            ) : null}
            {section.items.map(item => (
              <SidebarNavItem key={item.id} item={item} count={counts[item.id]} onNavigate={onNavigate} />
            ))}
          </Fragment>
        ))}
      </nav>
      <div className="border-separator flex flex-col gap-0.5 border-t pt-2">
        <ViewGalleryLink />
        <UserMenu />
      </div>
    </aside>
  )
}

function SidebarNavItem({ item, count, onNavigate }: { item: NavItem, count?: NavCount, onNavigate?: () => void }) {
  const { t } = useTranslation()
  const Icon = item.icon
  return (
    <NavLink to={item.to} end={item.end} onClick={onNavigate}>
      {({ isActive }) => (
        <span
          className={clsxm(
            ITEM_CLASS,
            isActive ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:bg-fill/30 hover:text-text',
          )}
        >
          <Icon className={clsxm('size-4 shrink-0', isActive ? 'text-accent' : 'text-text-tertiary')} />
          <span className="min-w-0 truncate">{t(item.labelKey)}</span>
          {count ? (
            <span
              className={clsxm(
                'ml-auto rounded-full px-[7px] py-px text-xs leading-4 font-medium',
                count.tone === 'warn' ? 'bg-orange/16 text-orange' : 'bg-fill-secondary text-text',
              )}
            >
              {count.value}
            </span>
          ) : null}
        </span>
      )}
    </NavLink>
  )
}

function ViewGalleryLink() {
  const { t } = useTranslation()
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })
  const workspace = session?.requestedWorkspace ?? session?.activeWorkspace ?? null
  return (
    <a
      href={resolveGalleryUrl(workspace?.slug)}
      target="_blank"
      rel="noreferrer"
      className={clsxm(ITEM_CLASS, 'text-text-secondary hover:bg-fill/30 hover:text-text')}
    >
      <ExternalLink className="text-text-tertiary size-4 shrink-0" />
      {t('nav.view-gallery')}
    </a>
  )
}
