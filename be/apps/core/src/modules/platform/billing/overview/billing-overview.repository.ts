import { billingSubscriptions, photoAssets, tenantDomains } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import type { BillingProvider, BillingSubscriptionStatus } from '../billing-domain.types'

const ENTITLING_STATUSES = ['active', 'cancel_scheduled', 'grace_period', 'conflict'] as const
/** Statuses Plan & usage reports ahead of an ended subscription: entitling ones, plus a renewal being retried. */
const CURRENT_SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([...ENTITLING_STATUSES, 'billing_retry'])

@injectable()
export class BillingOverviewRepository {
  constructor(private readonly dbAccessor: DbAccessor) {}

  async countLibraryItems(tenantId: string): Promise<number> {
    const [row] = await this.dbAccessor
      .get()
      .select({ total: sql<number>`count(*)` })
      .from(photoAssets)
      .where(eq(photoAssets.tenantId, tenantId))
    return Number(row?.total ?? 0)
  }

  async countCustomDomains(tenantId: string): Promise<number> {
    const [row] = await this.dbAccessor
      .get()
      .select({ total: sql<number>`count(*)` })
      .from(tenantDomains)
      .where(eq(tenantDomains.tenantId, tenantId))
    return Number(row?.total ?? 0)
  }

  async getActiveProvider(tenantId: string): Promise<BillingProvider | null> {
    const [row] = await this.dbAccessor
      .get()
      .select({ provider: billingSubscriptions.provider })
      .from(billingSubscriptions)
      .where(
        and(eq(billingSubscriptions.tenantId, tenantId), inArray(billingSubscriptions.status, [...ENTITLING_STATUSES])),
      )
      .orderBy(desc(billingSubscriptions.providerUpdatedAt))
      .limit(1)
    return row?.provider ?? null
  }

  /**
   * The subscription Plan & usage reports: the newest one that still entitles (or is retrying a renewal), so an
   * older active subscription is not hidden by a newer ended one; otherwise the newest of any status.
   */
  async getLatestSubscription(tenantId: string): Promise<{
    provider: BillingProvider
    status: BillingSubscriptionStatus
    periodEnd: string | null
    cancelAtPeriodEnd: boolean
  } | null> {
    const rows = await this.dbAccessor
      .get()
      .select({
        provider: billingSubscriptions.provider,
        status: billingSubscriptions.status,
        periodEnd: billingSubscriptions.periodEnd,
        cancelAtPeriodEnd: billingSubscriptions.cancelAtPeriodEnd,
      })
      .from(billingSubscriptions)
      .where(eq(billingSubscriptions.tenantId, tenantId))
      .orderBy(desc(billingSubscriptions.createdAt), desc(billingSubscriptions.id))
    // A workspace has a handful of subscription rows at most, so the choice is made here, not in SQL.
    return rows.find(row => CURRENT_SUBSCRIPTION_STATUSES.has(row.status)) ?? rows[0] ?? null
  }
}
