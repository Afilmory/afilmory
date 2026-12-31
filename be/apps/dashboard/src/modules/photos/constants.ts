import { getI18n } from '~/i18n'

import type { BillingUsageEventType } from './types'

export const BILLING_USAGE_EVENT_CONFIG: Record<
  BillingUsageEventType,
  { labelKey: I18nKeys, descriptionKey: I18nKeys, tone: 'accent' | 'warning' | 'muted' }
> = {
  'photo.asset.created': {
    labelKey: 'photos.usage.photo-created.label',
    descriptionKey: 'photos.usage.photo-created.description',
    tone: 'accent',
  },
  'photo.asset.deleted': {
    labelKey: 'photos.usage.photo-deleted.label',
    descriptionKey: 'photos.usage.photo-deleted.description',
    tone: 'warning',
  },
  'data.sync.completed': {
    labelKey: 'photos.usage.sync-completed.label',
    descriptionKey: 'photos.usage.sync-completed.description',
    tone: 'muted',
  },
}

export function getUsageEventLabel(eventType: BillingUsageEventType): string {
  const i18n = getI18n()
  const key = BILLING_USAGE_EVENT_CONFIG[eventType]?.labelKey
  return key ? i18n.t(key) : eventType
}

export function getUsageEventDescription(eventType: BillingUsageEventType): string {
  const i18n = getI18n()
  const key = BILLING_USAGE_EVENT_CONFIG[eventType]?.descriptionKey ?? null
  return key ? i18n.t(key) : ''
}
