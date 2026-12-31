import { AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { StatusBadge } from '~/components/ui-kit/StatusBadge'

import type { PhotoBadge as PhotoBadgeKind } from '../../photo-status'

const BADGE_LABEL_KEYS = {
  missing: 'photos.badge.missing',
  changed: 'photos.badge.changed',
  attention: 'photos.badge.attention',
  new: 'photos.badge.new',
} as const satisfies Record<PhotoBadgeKind, I18nKeys>

/** File missing / Changed in storage (orange) or New (accent); the sheet head adds the warning icon. */
export function PhotoBadge({ kind, withIcon = false }: { kind: PhotoBadgeKind, withIcon?: boolean }) {
  const { t } = useTranslation()
  const tone = kind === 'new' ? 'info' : 'warn'
  return (
    <StatusBadge tone={tone} icon={withIcon && tone === 'warn' ? <AlertTriangle className="size-3" /> : undefined}>
      {t(BADGE_LABEL_KEYS[kind])}
    </StatusBadge>
  )
}
