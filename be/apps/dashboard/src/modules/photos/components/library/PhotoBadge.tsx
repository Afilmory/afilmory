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

/** Over a photo the tinted pill vanishes on bright images, so it sits on an opaque dark backing in the tone's text colour. */
const OVER_IMAGE_CLASS = {
  warn: 'bg-background/85 ring-1 ring-orange/35 backdrop-blur-sm',
  info: 'bg-background/85 ring-1 ring-accent/35 backdrop-blur-sm',
} as const

type PhotoBadgeProps = {
  kind: PhotoBadgeKind
  withIcon?: boolean
  /** Placed on top of the photo (grid card), not beside it. */
  overImage?: boolean
}

/** File missing / Changed in storage (orange) or New (accent); the sheet head adds the warning icon. */
export function PhotoBadge({ kind, withIcon = false, overImage = false }: PhotoBadgeProps) {
  const { t } = useTranslation()
  const tone = kind === 'new' ? 'info' : 'warn'
  return (
    <StatusBadge
      tone={tone}
      icon={withIcon && tone === 'warn' ? <AlertTriangle className="size-3" /> : undefined}
      className={overImage ? OVER_IMAGE_CLASS[tone] : undefined}
    >
      {t(BADGE_LABEL_KEYS[kind])}
    </StatusBadge>
  )
}
