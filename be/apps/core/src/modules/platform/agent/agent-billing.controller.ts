import { AllowPlaceholderTenant } from '@core/decorators/allow-placeholder.decorator'
import { SkipTenantGuard } from '@core/decorators/skip-tenant.decorator'
import { BypassResponseTransform } from '@core/interceptors/response-transform.decorator'
import { SYSTEM_SETTING_DEFINITIONS } from '@core/modules/configuration/system-setting/system-setting.constants'
import { SystemSettingService } from '@core/modules/configuration/system-setting/system-setting.service'
import { SystemSettingStore } from '@core/modules/configuration/system-setting/system-setting.store.service'
import { BillingPlanService } from '@core/modules/platform/billing/plan/billing-plan.service'
import { StoragePlanService } from '@core/modules/platform/billing/plan/storage-plan.service'
import { AppStoreBillingService } from '@core/modules/platform/billing/providers/app-store/app-store-billing.service'
import { CreemWebhookService } from '@core/modules/platform/billing/providers/creem/creem-webhook.service'
import { Controller, Get, UseGuards } from '@tsuki-hono/common'

import { AgentReadKeyGuard } from './agent-read-key.guard'

/** The only settings this endpoint reads. Never add one marked `isSensitive`. */
const REPORTED_SETTINGS = {
  planQuotas: SYSTEM_SETTING_DEFINITIONS.billingPlanOverrides.key,
  planProducts: SYSTEM_SETTING_DEFINITIONS.billingPlanProducts.key,
  planPricing: SYSTEM_SETTING_DEFINITIONS.billingPlanPricing.key,
  storagePlanCatalog: SYSTEM_SETTING_DEFINITIONS.storagePlanCatalog.key,
  storagePlanProducts: SYSTEM_SETTING_DEFINITIONS.storagePlanProducts.key,
  storagePlanPricing: SYSTEM_SETTING_DEFINITIONS.storagePlanPricing.key,
  maxPhotoUploadSizeMb: SYSTEM_SETTING_DEFINITIONS.maxPhotoUploadSizeMb.key,
  maxDataSyncObjectSizeMb: SYSTEM_SETTING_DEFINITIONS.maxDataSyncObjectSizeMb.key,
  maxPhotoLibraryItems: SYSTEM_SETTING_DEFINITIONS.maxPhotoLibraryItems.key,
} as const

@Controller('agent/billing')
@SkipTenantGuard()
@AllowPlaceholderTenant()
@UseGuards(AgentReadKeyGuard)
@BypassResponseTransform()
export class AgentBillingController {
  constructor(
    private readonly settingStore: SystemSettingStore,
    private readonly systemSettings: SystemSettingService,
    private readonly billingPlans: BillingPlanService,
    private readonly storagePlans: StoragePlanService,
    private readonly creem: CreemWebhookService,
    private readonly appStore: AppStoreBillingService,
  ) {}

  /** `overrides` is what the database holds (null: the code default applies); the rest is what customers get. */
  @Get('/config')
  async getConfig() {
    const [stored, plans, storagePlans, managedProvider] = await Promise.all([
      this.settingStore.getMany(Object.values(REPORTED_SETTINGS)),
      this.billingPlans.getPublicPlanSummaries(),
      this.storagePlans.getPlanSummaries(),
      this.systemSettings.getManagedStorageProvider(),
    ])

    return {
      overrides: Object.fromEntries(
        Object.entries(REPORTED_SETTINGS).map(([name, key]) => [name, stored[key] ?? null]),
      ),
      plans,
      storagePlans,
      managedStorageConfigured: managedProvider !== null,
      payments: {
        creem: this.creem.isConfigured(),
        appStore: this.appStore.isConfigured(),
      },
    }
  }
}
