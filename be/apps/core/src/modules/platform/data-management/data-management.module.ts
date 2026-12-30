import { StorageDeletionModule } from '@core/modules/content/photo/deletion/storage-deletion.module'
import { Module } from '@tsuki-hono/common'

import { SystemSettingModule } from '../../configuration/system-setting/system-setting.module'
import { DataManagementController } from './data-management.controller'
import { DataManagementService } from './data-management.service'

@Module({
  imports: [SystemSettingModule, StorageDeletionModule],
  controllers: [DataManagementController],
  providers: [DataManagementService],
})
export class DataManagementModule {}
