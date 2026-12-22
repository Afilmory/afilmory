import { tenants } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { BizException, ErrorCode } from '@core/errors'
import { SystemSettingService } from '@core/modules/configuration/system-setting/system-setting.service'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { BillingPlanService } from './billing-plan.service'
import type { BillingPlanId } from './billing-plan.types'
import { isPhotoPack, PhotoPackService } from './photo-pack.service'
import { DEFAULT_MANAGED_STORAGE_PLAN_ID, DEFAULT_STORAGE_PLAN_CATALOG } from './storage-plan.constants'
import type {
  StoragePlanCatalog,
  StoragePlanDefinition,
  StoragePlanOverview,
  StoragePlanPaymentInfo,
  StoragePlanPricing,
  StoragePlanSummary,
} from './storage-plan.types'

export interface StorageQuotaSummary {
  appIncludedBytes: number
  storagePlanBytes: number | null
  totalBytes: number | null
}

@injectable()
export class StoragePlanService {
  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly systemSettingService: SystemSettingService,
    private readonly billingPlanService: BillingPlanService,
    private readonly photoPacks: PhotoPackService,
  ) {}

  async getPlanSummaries(): Promise<StoragePlanSummary[]> {
    const [catalog, pricing, products] = await Promise.all([
      this.getPlanCatalog(),
      this.systemSettingService.getStoragePlanPricing(),
      this.systemSettingService.getStoragePlanProducts(),
    ])

    return Object.entries(catalog)
      .map(([id, entry]) =>
        this.buildPlanSummary(
          {
            ...entry,
            id,
          },
          pricing[id],
          products[id],
        ))
      .filter(plan => plan.isActive !== false)
  }

  async getPlanById(planId: string): Promise<StoragePlanSummary | null> {
    const [catalog, pricing, products] = await Promise.all([
      this.getPlanCatalog(),
      this.systemSettingService.getStoragePlanPricing(),
      this.systemSettingService.getStoragePlanProducts(),
    ])

    const definition = catalog[planId]
    if (!definition) {
      return null
    }

    return this.buildPlanSummary({ ...definition, id: planId }, pricing[planId], products[planId])
  }

  async getQuotaForTenant(tenantId: string): Promise<StorageQuotaSummary> {
    const [tenantPlanId, resolvedPlanId, catalog] = await Promise.all([
      this.resolveStoragePlanIdForTenant(tenantId),
      this.billingPlanService.getPlanIdForTenant(tenantId),
      this.getPlanCatalog(),
    ])

    const appIncluded = this.billingPlanService.getIncludedStorageBytes(resolvedPlanId)
    const packs = await this.photoPacks.getActivePacks(tenantId, resolvedPlanId)
    const basePlanId = this.resolveBasePlanId(tenantPlanId, catalog)
    const storagePlan = basePlanId ? catalog[basePlanId] : undefined
    const storagePlanCapacity = storagePlan?.capacityBytes
    // The free allowance is a floor, not a bonus: a plan that includes more storage replaces it.
    const isReplacedByPlan = basePlanId === DEFAULT_MANAGED_STORAGE_PLAN_ID && appIncluded >= (storagePlanCapacity ?? 0)
    const basePlanBytes = storagePlanCapacity === undefined || isReplacedByPlan ? 0 : storagePlanCapacity
    const storagePlanBytes = basePlanBytes === null ? null : basePlanBytes + packs.storageBytes

    const totalBytes
      = appIncluded === Number.POSITIVE_INFINITY || storagePlanCapacity === null
        ? null
        : (appIncluded || 0) + (storagePlanBytes || 0)

    return {
      appIncludedBytes: appIncluded,
      storagePlanBytes,
      totalBytes,
    }
  }

  /** Managed storage a plan starts with, before any purchased storage. Undefined when the platform offers none. */
  async getBaseStorageBytes(planId: BillingPlanId): Promise<number | null | undefined> {
    if (!(await this.systemSettingService.getManagedStorageProvider())) {
      return undefined
    }
    const included = this.billingPlanService.getIncludedStorageBytes(planId)
    if (included === Number.POSITIVE_INFINITY) {
      return null
    }
    const catalog = await this.getPlanCatalog()
    return Math.max(included, catalog[DEFAULT_MANAGED_STORAGE_PLAN_ID]?.capacityBytes ?? 0)
  }

  async getPlanSummaryForTenant(tenantId: string): Promise<StoragePlanSummary | null> {
    const planId = this.resolveBasePlanId(
      await this.resolveStoragePlanIdForTenant(tenantId),
      await this.getPlanCatalog(),
    )
    const plan = planId ? await this.getPlanById(planId) : null
    return plan?.id === DEFAULT_MANAGED_STORAGE_PLAN_ID ? await this.withTotalStorage(plan, tenantId) : plan
  }

  /** Packs come on top of a workspace's storage plan, so one is never the plan itself. */
  private resolveBasePlanId(planId: string | null, catalog: Record<string, StoragePlanDefinition>): string | null {
    return planId && isPhotoPack(catalog[planId]) ? DEFAULT_MANAGED_STORAGE_PLAN_ID : planId
  }

  /** Shows what the workspace really has once its application plan and packs are counted. */
  private async withTotalStorage(plan: StoragePlanSummary, tenantId: string): Promise<StoragePlanSummary> {
    const { totalBytes } = await this.getQuotaForTenant(tenantId)
    if (totalBytes === plan.capacityBytes) {
      return plan
    }
    if (totalBytes === null) {
      return { ...plan, name: 'Managed Storage', description: null, capacityBytes: null }
    }
    return {
      ...plan,
      name: `Managed Storage • ${totalBytes / 1024 ** 3}GB`,
      description: null,
      capacityBytes: totalBytes,
    }
  }

  /**
   * `tenants.storagePlanId` is written only by the entitlement projection, so a resolved plan
   * already implies a live grant — no second lookup against provider tables.
   */
  async getActivePlanSummaryForTenant(tenantId: string): Promise<StoragePlanSummary | null> {
    const plan = await this.getPlanSummaryForTenant(tenantId)
    return plan && plan.isActive !== false ? plan : null
  }

  async getOverviewForCurrentTenant(): Promise<StoragePlanOverview> {
    const tenant = requireTenantContext()
    const planId = await this.billingPlanService.getPlanIdForTenant(tenant.tenant.id)
    const [plans, currentPlan, providerKey, packs] = await Promise.all([
      this.getPlanSummaries(),
      this.getPlanSummaryForTenant(tenant.tenant.id),
      this.systemSettingService.getManagedStorageProviderKey(),
      this.photoPacks.getActivePacks(tenant.tenant.id, planId),
    ])

    return {
      managedStorageEnabled: Boolean(providerKey),
      managedProviderKey: providerKey ?? null,
      currentPlanId: currentPlan?.id ?? null,
      currentPlan,
      availablePlans: plans
        .filter(plan => !isPhotoPack(plan) || Boolean(plan.payment?.creemProductId))
        .map(plan => (plan.id === currentPlan?.id ? currentPlan : plan)),
      canBuyPacks: planId !== 'free',
      activePacks: packs.packs,
    }
  }

  private async resolveStoragePlanIdForTenant(tenantId: string): Promise<string | null> {
    const db = this.dbAccessor.get()
    const [record] = await db
      .select({ storagePlanId: tenants.storagePlanId })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1)

    if (!record) {
      throw new BizException(ErrorCode.TENANT_NOT_FOUND)
    }
    const planId = record.storagePlanId?.trim()
    return planId && planId.length > 0 ? planId : null
  }

  private async getPlanCatalog(): Promise<Record<string, StoragePlanDefinition>> {
    const config = await this.systemSettingService.getStoragePlanCatalog()
    const merged: StoragePlanCatalog = { ...DEFAULT_STORAGE_PLAN_CATALOG, ...config }
    return Object.entries(merged).reduce<Record<string, StoragePlanDefinition>>((acc, [id, entry]) => {
      if (!id) {
        return acc
      }
      acc[id] = {
        id,
        name: entry.name,
        description: entry.description ?? null,
        capacityBytes: entry.capacityBytes ?? 0,
        extraPhotos: entry.extraPhotos ?? 0,
        isActive: entry.isActive ?? true,
      }
      return acc
    }, {})
  }

  private buildPlanSummary(
    definition: StoragePlanDefinition,
    pricing?: StoragePlanPricing,
    payment?: StoragePlanPaymentInfo,
  ): StoragePlanSummary {
    return {
      ...definition,
      pricing,
      payment,
    }
  }
}
