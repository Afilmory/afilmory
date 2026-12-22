import { billingSubscriptions } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { createLogger } from '@tsuki-hono/common'
import { and, eq, lte } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { BillingEntitlementService } from './billing-entitlement.service'

const SWEEP_INTERVAL_MS = 60 * 60 * 1000

/**
 * A subscription cancelled mid-period keeps its plan until the period is over. The provider reports the
 * cancellation right away and sends nothing on the last day, so the plan has to be ended from here.
 */
@injectable()
export class SubscriptionExpiryService {
  private readonly logger = createLogger('SubscriptionExpiry')
  private timer?: ReturnType<typeof setInterval>

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly entitlements: BillingEntitlementService,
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

  async sweep(): Promise<void> {
    try {
      for (const { id, tenantId } of await this.listEnded()) {
        await this.entitlements.expireEndedSubscription(id, tenantId).catch((error) => {
          this.logger.error(`Failed to end subscription ${id} of tenant ${tenantId}`, error)
        })
      }
    }
    catch (error) {
      this.logger.error('Subscription expiry sweep failed', error)
    }
  }

  async listEnded(): Promise<Array<{ id: string, tenantId: string }>> {
    return await this.dbAccessor
      .get()
      .select({ id: billingSubscriptions.id, tenantId: billingSubscriptions.tenantId })
      .from(billingSubscriptions)
      .where(
        and(
          eq(billingSubscriptions.status, 'cancel_scheduled'),
          lte(billingSubscriptions.periodEnd, new Date().toISOString()),
        ),
      )
  }
}
