import { Button } from '@afilmory/ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Notice, Panel } from '~/components/ui-kit'
import { parseServerDate } from '~/lib/server-date'
import { formatBytes } from '~/modules/photos/components/library/photo-upload/utils'

import type { SubscriptionLine } from '../../subscription-status'
import { resolveSubscriptionLine } from '../../subscription-status'
import type { BillingOverview, BillingPlanSummary } from '../../types'
import { PlanMeters } from './PlanMeters'
import { usePlanCheckout } from './usePlanCheckout'

const PLAN_DESCRIPTION_KEYS: Record<string, I18nKeys> = {
  free: 'plan.description.free',
  pro: 'plan.description.pro',
  friend: 'plan.description.friend',
}

const STATUS_KEYS = {
  'renews': ['plan.status.renews', 'plan.status.renews-undated'],
  'ends': ['plan.status.ends', 'plan.status.ends-undated'],
  'payment-retrying': ['plan.status.payment-retrying', 'plan.status.payment-retrying'],
  'grace-period': ['plan.status.grace-period', 'plan.status.grace-period-undated'],
  'pending': ['plan.status.pending', 'plan.status.pending'],
} as const satisfies Record<SubscriptionLine['kind'], readonly [I18nKeys, I18nKeys]>

const NOTE_KEYS: Partial<Record<SubscriptionLine['kind'], I18nKeys>> = {
  'ends': 'plan.status.note.renewal-off',
  'payment-retrying': 'plan.status.note.payment-retrying',
  'grace-period': 'plan.status.note.grace-period',
}

const MANAGE_LABEL_KEYS: Partial<Record<SubscriptionLine['kind'], I18nKeys>> = {
  'ends': 'plan.manage.resume',
  'payment-retrying': 'plan.manage.update-payment',
  'grace-period': 'plan.manage.update-payment',
}

interface PlanOverviewPanelProps {
  overview: BillingOverview
  plan: BillingPlanSummary | null
  onUpgrade?: () => void
}

/** Current plan: name with the subscription's status line, how it is paid and managed, then the four meters. */
export function PlanOverviewPanel({ overview, plan, onUpgrade }: PlanOverviewPanelProps) {
  const { t } = useTranslation()
  const formatDate = useDateFormatter()
  const line = resolveSubscriptionLine(overview.subscription)
  const { openPortal, pending, canOpenPortal } = usePlanCheckout()

  const planName = overview.applicationPlan.name
  const title = line
    ? `${planName} · ${line.date ? t(STATUS_KEYS[line.kind][0], { date: formatDate(line.date) }) : t(STATUS_KEYS[line.kind][1])}`
    : planName
  const descriptionKey = PLAN_DESCRIPTION_KEYS[overview.applicationPlan.id]
  const note = line ? NOTE_KEYS[line.kind] : undefined
  const paidBy = line ? t(line.manage === 'app-store' ? 'plan.paid-by.app-store' : 'plan.paid-by.card') : null
  const description = [note ? t(note) : descriptionKey ? t(descriptionKey) : plan?.description, paidBy]
    .filter(Boolean)
    .join(' · ')
  const uploadLimit = plan?.quotas.maxUploadSizeMb

  const manage = !line ? null : line.manage === 'app-store' ? (
    <span className="text-text-secondary text-sm">{t('plan.manage.app-store')}</span>
  ) : canOpenPortal ? (
    <Button type="button" variant="secondary" size="sm" isLoading={pending === 'portal'} onClick={openPortal}>
      {t(MANAGE_LABEL_KEYS[line.kind] ?? 'plan.manage.portal')}
    </Button>
  ) : null

  return (
    <Panel title={title} description={description || undefined} actions={manage}>
      <PlanMeters dimensions={overview.dimensions} onUpgrade={onUpgrade} />
      <p className="text-text-tertiary mt-2.5 text-xs">
        {typeof uploadLimit === 'number'
          ? `${t('plan.meter.caption.upload-size', { size: formatBytes(uploadLimit * 1024 * 1024) })} `
          : ''}
        {t('plan.meter.caption.own-storage')}
      </p>
    </Panel>
  )
}

/** Renewal is off: say what the workspace drops to when the period ends, from the Free plan's own limits. */
export function PlanEndingNotice({
  overview,
  freePlan,
}: {
  overview: BillingOverview
  freePlan: BillingPlanSummary | null
}) {
  const { t, i18n } = useTranslation()
  const formatDate = useDateFormatter()
  const line = resolveSubscriptionLine(overview.subscription)
  if (line?.kind !== 'ends' || overview.applicationPlan.id === 'free') {
    return null
  }
  const photos = freePlan?.quotas.libraryItemLimit
  const storage = freePlan?.storageBytes
  const hasLimits
    = typeof photos === 'number' && typeof storage === 'number' && freePlan?.quotas.customDomainLimit === 0
  return (
    <Notice
      tone="warn"
      title={line.date ? t('plan.ending.title', { date: formatDate(line.date) }) : t('plan.ending.title-undated')}
    >
      {hasLimits
        ? t('plan.ending.free-limits', {
            photos: new Intl.NumberFormat(i18n.language).format(photos),
            storage: storage > 0 ? formatBytes(storage) : '0 B',
          })
        : null}
    </Notice>
  )
}

function useDateFormatter() {
  const { i18n } = useTranslation()
  const locale = i18n.language ?? i18n.resolvedLanguage ?? 'en'
  return useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
    return (iso: string) => {
      const date = parseServerDate(iso)
      return Number.isNaN(date.getTime()) ? iso : formatter.format(date)
    }
  }, [locale])
}
