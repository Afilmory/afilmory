import { billingOffers, billingSubscriptions, tenants } from '@afilmory/db'
import { env } from '@afilmory/env'
import { DbAccessor } from '@core/database/database.provider'
import { SystemSettingService } from '@core/modules/configuration/system-setting/system-setting.service'
import { createCreemClient } from '@creem_io/better-auth/server'
import { createLogger } from '@tsuki-hono/common'
import { and, eq, inArray } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { isPhotoPack } from '../plan/photo-pack.service'
import { DEFAULT_STORAGE_PLAN_CATALOG } from '../plan/storage-plan.constants'

const RENEWING_STATUSES = ['active', 'billing_retry', 'grace_period'] as const
const SWEEP_INTERVAL_MS = 60 * 60 * 1000

@injectable()
export class PhotoPackRenewalService {
  private readonly logger = createLogger('PhotoPackRenewal')
  private timer?: ReturnType<typeof setInterval>

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly systemSettings: SystemSettingService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.sweep()
    this.timer = setInterval(() => {
      void this.sweep()
    }, SWEEP_INTERVAL_MS)
  }

  async onModuleDestroy(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer)
    }
  }

  /** Creem gets a 200 even when its webhook failed here and never retries, so missed cancellations are caught up. */
  async sweep(): Promise<void> {
    try {
      for (const tenantId of await this.listTenantsToStop()) {
        await this.stopForTenant(tenantId).catch((error) => {
          this.logger.error(`Failed to stop photo packs of tenant ${tenantId}`, error)
        })
      }
    }
    catch (error) {
      this.logger.error('Photo pack sweep failed', error)
    }
  }

  async listTenantsToStop(): Promise<string[]> {
    const rows = await this.dbAccessor
      .get()
      .selectDistinct({ tenantId: billingSubscriptions.tenantId })
      .from(billingSubscriptions)
      .innerJoin(tenants, eq(tenants.id, billingSubscriptions.tenantId))
      .where(
        and(
          eq(tenants.planId, 'free'),
          eq(billingSubscriptions.provider, 'creem'),
          inArray(billingSubscriptions.status, RENEWING_STATUSES),
        ),
      )
    return rows.map(row => row.tenantId)
  }

  /** Packs do nothing without Pro, so a workspace back on the free plan must not keep paying for them. */
  async stopForTenant(tenantId: string): Promise<void> {
    const db = this.dbAccessor.get()
    const subscriptions = await db
      .select({
        applicationPlanId: billingOffers.applicationPlanId,
        externalSubscriptionId: billingSubscriptions.externalSubscriptionId,
        id: billingSubscriptions.id,
        status: billingSubscriptions.status,
        storagePlanId: billingOffers.storagePlanId,
      })
      .from(billingSubscriptions)
      .innerJoin(billingOffers, eq(billingOffers.id, billingSubscriptions.offerId))
      .where(
        and(
          eq(billingSubscriptions.tenantId, tenantId),
          eq(billingSubscriptions.provider, 'creem'),
          inArray(billingSubscriptions.status, RENEWING_STATUSES),
        ),
      )
    // A failed Pro payment is usually fixed within days; the packs only go once Pro is really over.
    if (subscriptions.some(row => row.applicationPlanId && row.status === 'billing_retry')) {
      return
    }

    const catalog = { ...DEFAULT_STORAGE_PLAN_CATALOG, ...(await this.systemSettings.getStoragePlanCatalog()) }
    for (const subscription of subscriptions) {
      if (!subscription.storagePlanId || !isPhotoPack(catalog[subscription.storagePlanId])) {
        continue
      }
      await this.cancelAtPeriodEnd(subscription.externalSubscriptionId)
      await db
        .update(billingSubscriptions)
        .set({ cancelAtPeriodEnd: true, status: 'cancel_scheduled', updatedAt: new Date().toISOString() })
        .where(eq(billingSubscriptions.id, subscription.id))
    }
  }

  async cancelAtPeriodEnd(subscriptionId: string): Promise<void> {
    const creem = createCreemClient({ apiKey: env.CREEM_API_KEY ?? '', testMode: env.NODE_ENV !== 'production' })
    await creem.subscriptions.cancel(subscriptionId, { mode: 'scheduled', onExecute: 'cancel' })
  }
}
