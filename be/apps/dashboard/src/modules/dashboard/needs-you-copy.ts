import type { TFunction } from 'i18next'
import type { LucideIcon } from 'lucide-react'
import { CreditCard, Flag, Globe, HardDrive, Images, MessageSquare, TriangleAlert } from 'lucide-react'

import type { NeedsYouRow } from './needs-you'

export type NeedsYouFormatters = {
  number: (value: number) => string
  /** A usage amount in its unit ("8.3 GB", "1,000"). */
  usage: (value: number, unit: 'bytes' | 'count' | 'megabytes') => string
  percent: (ratio: number) => string
  date: (iso: string) => string
}

export type NeedsYouCopy = {
  icon: LucideIcon
  title: string
  detail: string | null
  action: string
}

/** The owner-facing words for one "Needs you" row (board spec-status). */
export function describeNeedsYouRow(row: NeedsYouRow, t: TFunction, format: NeedsYouFormatters): NeedsYouCopy {
  switch (row.kind) {
    case 'photos': {
      const parts = [
        row.missing > 0
          ? t('dashboard.home.needs.photos.missing', { count: row.missing, value: format.number(row.missing) })
          : null,
        row.changed > 0
          ? t('dashboard.home.needs.photos.changed', { count: row.changed, value: format.number(row.changed) })
          : null,
        row.duplicate > 0
          ? t('dashboard.home.needs.photos.duplicate', { count: row.duplicate, value: format.number(row.duplicate) })
          : null,
      ].filter(Boolean)
      return {
        icon: TriangleAlert,
        title: t('dashboard.home.needs.photos.title', { count: row.total, value: format.number(row.total) }),
        detail: parts.length > 0 ? parts.join(' · ') : null,
        action: t('dashboard.home.needs.action.review'),
      }
    }
    case 'usage': {
      const isStorage = row.reason === 'storage'
      const used = format.usage(row.used, row.unit)
      const limit = format.usage(row.limit, row.unit)
      const percent = format.percent(row.limit > 0 ? row.used / row.limit : 1)
      const titleKey = isStorage
        ? (
            {
              near: 'dashboard.home.needs.storage.near',
              reached: 'dashboard.home.needs.storage.reached',
              over: 'dashboard.home.needs.storage.over',
            } as const
          )[row.status]
        : (
            {
              near: 'dashboard.home.needs.library.near',
              reached: 'dashboard.home.needs.library.reached',
              over: 'dashboard.home.needs.library.over',
            } as const
          )[row.status]
      return {
        icon: isStorage ? HardDrive : Images,
        title: t(titleKey, { percent }),
        detail:
          row.status === 'near'
            ? t('dashboard.home.needs.usage.left', {
                amount: format.usage(Math.max(0, row.limit - row.used), row.unit),
                limit,
                plan: row.planName,
              })
            : t('dashboard.home.needs.usage.used', { used, limit, plan: row.planName }),
        action: isStorage ? t('dashboard.home.needs.action.more-storage') : t('dashboard.home.needs.action.see-plans'),
      }
    }
    case 'subscription': {
      const date = row.periodEnd ? format.date(row.periodEnd) : null
      if (row.status === 'cancel_scheduled') {
        return {
          icon: CreditCard,
          title: date
            ? t('dashboard.home.needs.subscription.ending', { date })
            : t('dashboard.home.needs.subscription.ending-undated'),
          detail: t('dashboard.home.needs.subscription.renewal-off'),
          action: t('dashboard.home.needs.action.plan'),
        }
      }
      return {
        icon: CreditCard,
        title: t('dashboard.home.needs.subscription.payment-failed'),
        detail:
          row.status === 'grace_period'
            ? date
              ? t('dashboard.home.needs.subscription.grace', { date })
              : t('dashboard.home.needs.subscription.grace-undated')
            : t('dashboard.home.needs.subscription.retrying'),
        action: t('dashboard.home.needs.action.plan'),
      }
    }
    case 'domain': {
      const pending = row.status === 'pending'
      return {
        icon: Globe,
        title: pending
          ? t('dashboard.home.needs.domain.pending', { domain: row.domain })
          : t('dashboard.home.needs.domain.disabled', { domain: row.domain }),
        detail: pending
          ? t('dashboard.home.needs.domain.pending-detail')
          : t('dashboard.home.needs.domain.disabled-detail'),
        action: t('dashboard.home.needs.action.check'),
      }
    }
    case 'reports': {
      return {
        icon: Flag,
        title: t('dashboard.home.needs.reports.title', { count: row.count, value: format.number(row.count) }),
        detail: t('dashboard.home.needs.reports.detail'),
        action: t('dashboard.home.needs.action.review'),
      }
    }
    case 'comments': {
      const value = row.more ? `${format.number(row.count)}+` : format.number(row.count)
      const [first, ...others] = row.authors
      const lead = first
        ? row.firstPhotoTitle
          ? t('dashboard.home.needs.comments.first', { name: first, photo: row.firstPhotoTitle })
          : first
        : null
      return {
        icon: MessageSquare,
        title: t('dashboard.home.needs.comments.title', { count: row.count, value, date: format.date(row.since) }),
        detail: lead ? [lead, ...others].join(' · ') : null,
        action: t('dashboard.home.needs.action.open'),
      }
    }
  }
}
