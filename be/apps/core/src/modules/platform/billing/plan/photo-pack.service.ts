import { billingEntitlements } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { SystemSettingService } from '@core/modules/configuration/system-setting/system-setting.service'
import { and, eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { filterEffectiveEntitlements } from '../entitlement/billing-entitlement.policy'
import type { BillingPlanId } from './billing-plan.types'
import { DEFAULT_STORAGE_PLAN_CATALOG } from './storage-plan.constants'
import type { StoragePlanDefinition } from './storage-plan.types'

export interface ActivePhotoPacks {
  packs: number
  photos: number
  storageBytes: number
}

/** A pack raises photo limits as well as storage, and a workspace may own several of the same one. */
export function isPhotoPack(definition: Pick<StoragePlanDefinition, 'extraPhotos'> | null | undefined): boolean {
  return (definition?.extraPhotos ?? 0) > 0
}

@injectable()
export class PhotoPackService {
  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly systemSettings: SystemSettingService,
  ) {}

  /** Packs extend Pro, so they stop counting when the workspace falls back to the free plan. */
  async getActivePacks(tenantId: string, planId: BillingPlanId): Promise<ActivePhotoPacks> {
    const total: ActivePhotoPacks = { packs: 0, photos: 0, storageBytes: 0 }
    if (planId === 'free') {
      return total
    }

    const [entitlements, configured] = await Promise.all([
      this.dbAccessor
        .get()
        .select({
          endsAt: billingEntitlements.endsAt,
          rank: billingEntitlements.rank,
          sourceType: billingEntitlements.sourceType,
          startsAt: billingEntitlements.startsAt,
          value: billingEntitlements.value,
        })
        .from(billingEntitlements)
        .where(
          and(
            eq(billingEntitlements.tenantId, tenantId),
            eq(billingEntitlements.kind, 'managed_storage'),
            eq(billingEntitlements.status, 'active'),
          ),
        ),
      this.systemSettings.getStoragePlanCatalog(),
    ])
    const catalog = { ...DEFAULT_STORAGE_PLAN_CATALOG, ...configured }

    for (const { value } of filterEffectiveEntitlements(entitlements)) {
      const definition = catalog[value]
      if (!definition || !isPhotoPack(definition)) {
        continue
      }
      total.packs += 1
      total.photos += definition.extraPhotos ?? 0
      total.storageBytes += definition.capacityBytes ?? 0
    }
    return total
  }
}
