import type { BillingUsageEvent } from './types'

export interface UsageEventPart {
  key: I18nKeys
  values: { count: number }
}

export interface UsageEventDescription extends UsageEventPart {
  /** Extra clauses joined after the main text ("1 removed", "3 skipped"); only for imports. */
  parts?: UsageEventPart[]
}

const IMPORT_PARTS = [
  ['updated', 'plan.history.import-part.updated'],
  ['deleted', 'plan.history.import-part.removed'],
  ['skipped', 'plan.history.import-part.skipped'],
] as const satisfies ReadonlyArray<readonly [string, I18nKeys]>

/** One History row in the owner's words; null for rows another row already tells (photos an import added). */
export function describeUsageEvent(event: BillingUsageEvent): UsageEventDescription | null {
  const metadata = event.metadata ?? {}
  switch (event.eventType) {
    case 'photo.asset.created': {
      if (metadata.uploadSource === 'data-sync') {
        return null
      }
      return { key: 'plan.history.uploaded', values: { count: readCount(metadata.count, event.quantity) } }
    }
    case 'photo.asset.deleted': {
      return { key: 'plan.history.deleted', values: { count: readCount(metadata.count, event.quantity) } }
    }
    case 'data.sync.completed': {
      const summary = isRecord(metadata.summary) ? metadata.summary : {}
      const parts = IMPORT_PARTS.flatMap(([field, key]) => {
        const count = readCount(summary[field], 0)
        return count > 0 ? [{ key, values: { count } }] : []
      })
      return { key: 'plan.history.import-summary', values: { count: readCount(summary.inserted, 0) }, parts }
    }
    default: {
      return null
    }
  }
}

function readCount(value: unknown, fallback: number): number {
  const count = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.abs(count)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
