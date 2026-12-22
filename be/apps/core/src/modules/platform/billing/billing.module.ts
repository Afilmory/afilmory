import { DatabaseModule } from '@core/database/database.module'
import { SystemSettingModule } from '@core/modules/configuration/system-setting/system-setting.module'
import { ManagedStorageModule } from '@core/modules/platform/managed-storage/managed-storage.module'
import { Module } from '@tsuki-hono/common'

import { BillingController } from './billing.controller'
import { BillingCatalogListener } from './catalog/billing-catalog.listener'
import { BillingCatalogService } from './catalog/billing-catalog.service'
import { BillingEntitlementService } from './entitlement/billing-entitlement.service'
import { PhotoPackRenewalService } from './entitlement/photo-pack-renewal.service'
import { SubscriptionExpiryService } from './entitlement/subscription-expiry.service'
import { BillingOverviewRepository } from './overview/billing-overview.repository'
import { BillingOverviewService } from './overview/billing-overview.service'
import { BillingPlanService } from './plan/billing-plan.service'
import { PhotoPackService } from './plan/photo-pack.service'
import { StoragePlanService } from './plan/storage-plan.service'
import {
  AppStoreBillingController,
  AppStoreNotificationController,
} from './providers/app-store/app-store-billing.controller'
import { AppStoreBillingService } from './providers/app-store/app-store-billing.service'
import { AppStoreSignedDataService } from './providers/app-store/app-store-signed-data.service'
import { BillingProviderEventService } from './providers/billing-provider-event.service'
import { CreemBillingService } from './providers/creem/creem-billing.service'
import { CreemCheckoutService } from './providers/creem/creem-checkout.service'
import { CreemWebhookService } from './providers/creem/creem-webhook.service'
import { BillingUsageService } from './usage/billing-usage.service'

@Module({
  imports: [DatabaseModule, SystemSettingModule, ManagedStorageModule],
  controllers: [BillingController, AppStoreBillingController, AppStoreNotificationController],
  providers: [
    BillingUsageService,
    PhotoPackService,
    BillingPlanService,
    StoragePlanService,
    BillingCatalogService,
    BillingCatalogListener,
    PhotoPackRenewalService,
    BillingEntitlementService,
    SubscriptionExpiryService,
    BillingOverviewRepository,
    BillingOverviewService,
    BillingProviderEventService,
    AppStoreSignedDataService,
    AppStoreBillingService,
    CreemBillingService,
    CreemCheckoutService,
    CreemWebhookService,
  ],
})
export class BillingModule {}
