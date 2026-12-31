import { Button, Modal } from '@afilmory/ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import type { MeterTone, StatusTone } from '~/components/ui-kit'
import { Meter, StatusBadge } from '~/components/ui-kit'
import { ManagedStoragePlansModal } from '~/modules/storage-providers/components/ManagedStoragePlansModal'

import type { BillingQuotaDimension, BillingQuotaReason } from '../../types'
import type { UsageStatus } from '../usage/usage-model'
import { createUsageValueFormatter, nextUtcMonthStart, resolveUsageState, sortDimensions } from '../usage/usage-model'

const METER_LABEL_KEYS = {
  storage: 'plan.usage.dimension.storage',
  library_items: 'plan.meter.label.managed-photos',
  monthly_process: 'plan.usage.dimension.monthly-process',
  custom_domain: 'plan.usage.dimension.custom-domain',
} as const satisfies Record<BillingQuotaReason, I18nKeys>

const BADGES: Partial<Record<UsageStatus, { key: I18nKeys, tone: StatusTone }>> = {
  'near': { key: 'plan.usage.status.near', tone: 'warn' },
  'reached': { key: 'plan.usage.status.reached', tone: 'bad' },
  'over': { key: 'plan.usage.status.over', tone: 'bad' },
  'not-included': { key: 'plan.usage.status.not-included', tone: 'neutral' },
}

interface PlanMetersProps {
  dimensions: BillingQuotaDimension[]
  /** Free workspaces fix a full monthly allowance by upgrading; Pro ones wait for the reset. */
  onUpgrade?: () => void
}

/** The four allowances as meters; a meter that needs the owner carries the action that fixes it. */
export function PlanMeters({ dimensions, onUpgrade }: PlanMetersProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language ?? i18n.resolvedLanguage ?? 'en'
  const formatters = useMemo(
    () => ({
      value: createUsageValueFormatter(new Intl.NumberFormat(locale)),
      reset: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
    }),
    [locale],
  )
  const ownStorage = !dimensions.some(dimension => dimension.reason === 'storage')

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {sortDimensions(dimensions).map((dimension) => {
        const state = resolveUsageState(dimension)
        // A domain in use is a plain fact, not a warning; only going over (after a downgrade) needs the owner.
        const isDomainInUse = dimension.reason === 'custom_domain' && state.status === 'reached'
        const tone: MeterTone = isDomainInUse ? 'neutral' : toMeterTone(state.status)
        const badge = isDomainInUse
          ? { key: 'plan.meter.badge.used' as I18nKeys, tone: 'neutral' as StatusTone }
          : BADGES[state.status]
        const label
          = dimension.reason === 'library_items' && ownStorage
            ? t('plan.usage.dimension.library-items')
            : t(METER_LABEL_KEYS[dimension.reason])
        return (
          <Meter
            key={dimension.reason}
            label={label}
            value={formatters.value(dimension.used, dimension.unit)}
            limit={resolveLimitText(dimension, state.status, ownStorage, {
              t,
              formatValue: formatters.value,
              reset: formatters.reset.format(nextUtcMonthStart()),
            })}
            ratio={state.fill ?? 0}
            tone={tone}
            badge={badge ? <StatusBadge tone={badge.tone}>{t(badge.key)}</StatusBadge> : null}
            action={
              tone === 'neutral' ? null : (
                <MeterAction reason={dimension.reason} full={tone === 'bad'} onUpgrade={onUpgrade} />
              )
            }
          />
        )
      })}
    </div>
  )
}

function toMeterTone(status: UsageStatus): MeterTone {
  if (status === 'reached' || status === 'over') {
    return 'bad'
  }
  return status === 'near' ? 'warn' : 'neutral'
}

function resolveLimitText(
  dimension: BillingQuotaDimension,
  status: UsageStatus,
  ownStorage: boolean,
  helpers: {
    t: (key: I18nKeys, values?: Record<string, string>) => string
    formatValue: (value: number, unit: BillingQuotaDimension['unit']) => string
    reset: string
  },
): string {
  const { t } = helpers
  if (status === 'unlimited') {
    return dimension.reason === 'library_items' && ownStorage
      ? t('plan.meter.limit.own-storage')
      : t('plan.quotas.unlimited')
  }
  const limit = t('plan.meter.limit.of', { limit: helpers.formatValue(dimension.limit ?? 0, dimension.unit) })
  return dimension.reason === 'monthly_process'
    ? t('plan.meter.limit.of-resets', { limit, date: helpers.reset })
    : limit
}

function MeterAction({
  reason,
  full,
  onUpgrade,
}: {
  reason: BillingQuotaReason
  full: boolean
  onUpgrade?: () => void
}) {
  const { t } = useTranslation()
  switch (reason) {
    case 'storage':
    case 'library_items': {
      return (
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={() =>
            Modal.present(ManagedStoragePlansModal, full ? { reason: 'quota-exceeded' } : {}, {
              dismissOnOutsideClick: true,
            })}
        >
          {t('plan.usage.action.more-storage')}
        </Button>
      )
    }
    case 'custom_domain': {
      return (
        <Link to="/domain" className="text-accent text-xs font-medium hover:underline">
          {t('plan.meter.action.domains')}
        </Link>
      )
    }
    default: {
      return onUpgrade ? (
        <Button type="button" variant="secondary" size="xs" onClick={onUpgrade}>
          {t('plan.meter.action.upgrade')}
        </Button>
      ) : (
        <span className="text-text-tertiary text-xs">{t('plan.meter.action.wait-reset')}</span>
      )
    }
  }
}
