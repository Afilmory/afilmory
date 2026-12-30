import { clsxm, Spring } from '@afilmory/utils'
import { m } from 'motion/react'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'

import type { BillingQuotaDimension } from '../../types'
import type { UsageState, UsageStatus, UsageTone } from './usage-model'
import {
  createUsageValueFormatter,
  nextUtcMonthStart,
  resolveUsageState,
  TONE_BAR_CLASS,
  TONE_TEXT_CLASS,
  USAGE_LABEL_KEYS,
  usageTone,
} from './usage-model'

const meterI18nKeys = {
  unlimited: 'plan.quotas.unlimited',
  statusNear: 'plan.usage.status.near',
  statusReached: 'plan.usage.status.reached',
  statusOver: 'plan.usage.status.over',
  statusNotIncluded: 'plan.usage.status.not-included',
  helperRemaining: 'plan.usage.helper.remaining',
  helperReached: 'plan.usage.helper.reached',
  helperOverBy: 'plan.usage.helper.over-by',
  helperNotIncluded: 'plan.usage.helper.not-included',
  helperOwnStorage: 'plan.usage.helper.own-storage',
  helperMonthlyReset: 'plan.usage.helper.monthly-reset',
} as const satisfies Record<string, I18nKeys>

const STATUS_PILL: Partial<Record<UsageStatus, { key: I18nKeys, className: string }>> = {
  'near': { key: meterI18nKeys.statusNear, className: 'bg-orange/10 text-orange' },
  'reached': { key: meterI18nKeys.statusReached, className: 'bg-red/10 text-red' },
  'over': { key: meterI18nKeys.statusOver, className: 'bg-red/10 text-red' },
  'unlimited': { key: meterI18nKeys.unlimited, className: 'bg-fill text-text-secondary' },
  'not-included': { key: meterI18nKeys.statusNotIncluded, className: 'bg-fill text-text-secondary' },
}

const PANEL_TONE_CLASS: Record<UsageTone, string> = {
  neutral: 'bg-background-tertiary/60',
  warning: 'bg-orange/5',
  critical: 'bg-red/5',
}

export interface UsageMeterProps {
  dimension: BillingQuotaDimension
  /** compact: label, value and bar only, for the home summary. */
  variant?: 'card' | 'compact'
  /** The workspace keeps its photos in its own bucket, so the photo count has no ceiling. */
  ownStorage?: boolean
  action?: ReactNode
}

function useMeterFormatters() {
  const { i18n } = useTranslation()
  const locale = i18n.language ?? i18n.resolvedLanguage ?? 'en'
  return useMemo(() => {
    const numberFormatter = new Intl.NumberFormat(locale)
    return {
      value: createUsageValueFormatter(numberFormatter),
      percent: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }),
      resetDate: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }),
    }
  }, [locale])
}

export function UsageMeter({ dimension, variant = 'card', ownStorage = false, action }: UsageMeterProps) {
  const { t } = useTranslation()
  const formatters = useMeterFormatters()
  const state = resolveUsageState(dimension)
  const tone = usageTone(state.status)
  const pill = STATUS_PILL[state.status]
  const used = formatters.value(dimension.used, dimension.unit)
  const limit = dimension.limit === null ? null : formatters.value(dimension.limit, dimension.unit)
  const percent = state.ratio === null ? null : formatters.percent.format(state.ratio)
  const label = t(USAGE_LABEL_KEYS[dimension.reason])

  if (variant === 'compact') {
    return (
      <div className="min-w-0 space-y-2">
        <div className="flex min-h-5 items-center justify-between gap-2">
          <span className="text-text-secondary truncate text-xs font-medium">{label}</span>
          {pill && state.status !== 'normal' ? (
            <StatusPill className={pill.className}>{t(pill.key)}</StatusPill>
          ) : (
            percent && <span className="text-text-tertiary text-xs tabular-nums">{percent}</span>
          )}
        </div>
        <div className="text-sm tabular-nums">
          <span className={clsxm('font-semibold', TONE_TEXT_CLASS[tone])}>{used}</span>
          {limit !== null && <span className="text-text-tertiary">{` / ${limit}`}</span>}
        </div>
        <UsageBar state={state} tone={tone} size="sm" />
      </div>
    )
  }

  const helper = resolveHelper(dimension, state, ownStorage, formatters.value)
  return (
    <LinearBorderPanel className={clsxm('p-4 sm:p-5', PANEL_TONE_CLASS[tone])}>
      <div className="flex min-h-5 items-center justify-between gap-3">
        <span className="text-text-secondary text-xs font-medium tracking-wide uppercase">{label}</span>
        {pill && <StatusPill className={pill.className}>{t(pill.key)}</StatusPill>}
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-3">
        <div className="min-w-0 truncate tabular-nums">
          <span className={clsxm('text-2xl font-semibold', TONE_TEXT_CLASS[tone])}>{used}</span>
          {limit !== null && <span className="text-text-tertiary ml-1.5 text-sm">{`/ ${limit}`}</span>}
        </div>
        {percent && (
          <span className={clsxm('shrink-0 text-sm font-medium tabular-nums', TONE_TEXT_CLASS[tone])}>{percent}</span>
        )}
      </div>
      <UsageBar state={state} tone={tone} size="md" className="mt-3" />
      <div className="mt-3 flex items-end justify-between gap-3">
        <div className="text-text-tertiary min-w-0 space-y-0.5 text-xs leading-relaxed">
          {helper && <p>{t(helper.key, helper.values)}</p>}
          {dimension.reason === 'monthly_process' && (
            <p>{t(meterI18nKeys.helperMonthlyReset, { date: formatters.resetDate.format(nextUtcMonthStart()) })}</p>
          )}
        </div>
        {action}
      </div>
    </LinearBorderPanel>
  )
}

function resolveHelper(
  dimension: BillingQuotaDimension,
  state: UsageState,
  ownStorage: boolean,
  formatValue: (value: number, unit: BillingQuotaDimension['unit']) => string,
): { key: I18nKeys, values?: Record<string, string> } | null {
  const limit = dimension.limit ?? 0
  switch (state.status) {
    case 'unlimited': {
      // The pill already says so; only the own-storage case has more to tell.
      return dimension.reason === 'library_items' && ownStorage ? { key: meterI18nKeys.helperOwnStorage } : null
    }
    case 'not-included': {
      return { key: meterI18nKeys.helperNotIncluded }
    }
    case 'over': {
      return {
        key: meterI18nKeys.helperOverBy,
        values: { amount: formatValue(dimension.used - limit, dimension.unit) },
      }
    }
    case 'reached': {
      return { key: meterI18nKeys.helperReached }
    }
    default: {
      return {
        key: meterI18nKeys.helperRemaining,
        values: { amount: formatValue(limit - dimension.used, dimension.unit) },
      }
    }
  }
}

function StatusPill({ className, children }: { className: string, children: ReactNode }) {
  return (
    <span className={clsxm('shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold', className)}>{children}</span>
  )
}

function UsageBar({
  state,
  tone,
  size,
  className,
}: {
  state: UsageState
  tone: UsageTone
  size: 'sm' | 'md'
  className?: string
}) {
  const height = size === 'sm' ? 'h-1' : 'h-1.5'
  if (state.fill === null) {
    // Unlimited: a dashed rule rather than an empty track, which would read as nothing used.
    return (
      <div className={clsxm('flex items-center', height, className)} aria-hidden>
        <div className="border-fill-secondary w-full border-t border-dashed" />
      </div>
    )
  }
  const width = state.fill > 0 ? Math.max(state.fill, 0.02) : 0
  return (
    <div
      className={clsxm('bg-fill-tertiary w-full overflow-hidden rounded-full', height, className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(state.fill * 100)}
    >
      <m.div
        className={clsxm('h-full rounded-full', TONE_BAR_CLASS[tone])}
        initial={{ width: 0 }}
        animate={{ width: `${width * 100}%` }}
        transition={Spring.presets.smooth}
      />
    </div>
  )
}
