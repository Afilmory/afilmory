import { PhotoModule } from '@core/modules/content/photo/photo.module'
import { BillingModule } from '@core/modules/platform/billing/billing.module'
import { Module } from '@tsuki-hono/common'

import { SettingModule } from '../setting/setting.module'
import { StorageConnectionTester } from './storage-connection-tester.service'
import { StorageSettingController } from './storage-setting.controller'
import { StorageSettingService } from './storage-setting.service'

@Module({
  imports: [SettingModule, BillingModule, PhotoModule],
  controllers: [StorageSettingController],
  providers: [StorageSettingService, StorageConnectionTester],
})
export class StorageSettingModule {}
