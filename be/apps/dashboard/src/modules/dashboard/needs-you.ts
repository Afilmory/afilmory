/**
 * Home's "Needs you" rows (board spec-status): each source that is waiting on the owner becomes one row with
 * one place to fix it. Order: red, then orange, then info, then plain facts; inside a tone the source order
 * below. At most five rows, the rest counted. Sources that have not loaded (undefined) add nothing.
 */

export type NeedsYouTone = 'bad' | 'warn' | 'info' | 'neutral'

type ConflictType = 'missing-in-storage' | 'metadata-mismatch' | 'photo-id-conflict'
type UsageReason = 'storage' | 'library_items' | 'monthly_process' | 'custom_domain'
type UsageUnit = 'bytes' | 'count' | 'megabytes'

export type NeedsYouUsageDimension = {
  reason: UsageReason
  used: number
  limit: number | null
  unit: UsageUnit
  nearingLimit: boolean
}

export type NeedsYouInput = {
  /** Photos in conflict (GET /photos/sync/conflicts). */
  conflicts?: ReadonlyArray<{ type: ConflictType | null | undefined }>
  /** Billing overview: the plan the limits come from and its allowances. */
  usage?: { planName: string, dimensions: readonly NeedsYouUsageDimension[] }
  /** The newest subscription, or null when the workspace never subscribed. */
  subscription?: { status: string, currentPeriodEnd: string | null } | null
  domains?: ReadonlyArray<{ domain: string, status: string }>
  pendingReports?: number
  /** Comments since the owner last opened Comments; `more` = the count is a lower bound. */
  newComments?: { count: number, more: boolean, since: string, authors: string[], firstPhotoTitle: string | null }
}

export type NeedsYouRow
  = | {
    id: 'photos'
    kind: 'photos'
    tone: NeedsYouTone
    href: string
    total: number
    missing: number
    changed: number
    duplicate: number
  }
  | {
    id: `usage-${'storage' | 'library_items'}`
    kind: 'usage'
    tone: NeedsYouTone
    href: string
    reason: 'storage' | 'library_items'
    status: 'near' | 'reached' | 'over'
    used: number
    limit: number
    unit: UsageUnit
    planName: string
  }
  | {
    id: 'subscription'
    kind: 'subscription'
    tone: NeedsYouTone
    href: string
    status: 'cancel_scheduled' | 'grace_period' | 'billing_retry'
    periodEnd: string | null
  }
  | {
    id: `domain-${string}`
    kind: 'domain'
    tone: NeedsYouTone
    href: string
    domain: string
    status: 'pending' | 'disabled'
  }
  | { id: 'reports', kind: 'reports', tone: NeedsYouTone, href: string, count: number }
  | {
    id: 'comments'
    kind: 'comments'
    tone: NeedsYouTone
    href: string
    count: number
    more: boolean
    since: string
    authors: string[]
    firstPhotoTitle: string | null
  }

export const NEEDS_YOU_MAX_ROWS = 5

const TONE_ORDER: NeedsYouTone[] = ['bad', 'warn', 'info', 'neutral']

/** Allowances that land on managed storage (spec: managed storage, photos on managed storage). */
const USAGE_REASONS = ['storage', 'library_items'] as const

const SUBSCRIPTION_TONES: Record<string, NeedsYouTone | undefined> = {
  grace_period: 'bad',
  billing_retry: 'bad',
  cancel_scheduled: 'warn',
}

function usageStatus(dimension: NeedsYouUsageDimension): 'near' | 'reached' | 'over' | null {
  const { used, limit } = dimension
  if (limit === null) {
    return null
  }
  if (limit <= 0) {
    return used > 0 ? 'over' : null
  }
  if (used > limit) {
    return 'over'
  }
  if (used >= limit) {
    return 'reached'
  }
  return dimension.nearingLimit ? 'near' : null
}

function collectRows(input: NeedsYouInput): NeedsYouRow[] {
  const rows: NeedsYouRow[] = []

  if (input.conflicts && input.conflicts.length > 0) {
    const count = (type: ConflictType) => input.conflicts!.filter(conflict => conflict.type === type).length
    rows.push({
      id: 'photos',
      kind: 'photos',
      tone: 'warn',
      href: '/photos?filter=attention',
      total: input.conflicts.length,
      missing: count('missing-in-storage'),
      changed: count('metadata-mismatch'),
      duplicate: count('photo-id-conflict'),
    })
  }

  if (input.usage) {
    for (const reason of USAGE_REASONS) {
      const dimension = input.usage.dimensions.find(item => item.reason === reason)
      const status = dimension ? usageStatus(dimension) : null
      if (!dimension || !status) {
        continue
      }
      rows.push({
        id: `usage-${reason}`,
        kind: 'usage',
        tone: status === 'near' ? 'warn' : 'bad',
        href: '/plan',
        reason,
        status,
        used: dimension.used,
        limit: dimension.limit ?? 0,
        unit: dimension.unit,
        planName: input.usage.planName,
      })
    }
  }

  const subscription = input.subscription
  const subscriptionTone = subscription ? SUBSCRIPTION_TONES[subscription.status] : undefined
  if (subscription && subscriptionTone) {
    rows.push({
      id: 'subscription',
      kind: 'subscription',
      tone: subscriptionTone,
      href: '/plan',
      status: subscription.status as 'cancel_scheduled' | 'grace_period' | 'billing_retry',
      periodEnd: subscription.currentPeriodEnd,
    })
  }

  for (const domain of input.domains ?? []) {
    if (domain.status !== 'pending' && domain.status !== 'disabled') {
      continue
    }
    rows.push({
      id: `domain-${domain.domain}`,
      kind: 'domain',
      tone: domain.status === 'disabled' ? 'warn' : 'neutral',
      href: '/domain',
      domain: domain.domain,
      status: domain.status,
    })
  }

  if (input.pendingReports && input.pendingReports > 0) {
    rows.push({
      id: 'reports',
      kind: 'reports',
      tone: 'warn',
      href: '/comments?tab=reports',
      count: input.pendingReports,
    })
  }

  if (input.newComments && input.newComments.count > 0) {
    rows.push({ id: 'comments', kind: 'comments', tone: 'info', href: '/comments?filter=new', ...input.newComments })
  }

  return rows
}

export function buildNeedsYou(
  input: NeedsYouInput,
  max: number = NEEDS_YOU_MAX_ROWS,
): { rows: NeedsYouRow[], more: number } {
  const ordered = TONE_ORDER.flatMap(tone => collectRows(input).filter(row => row.tone === tone))
  return { rows: ordered.slice(0, max), more: Math.max(0, ordered.length - max) }
}
