import { TaskQueueModule } from '@afilmory/task-queue'
import { DatabaseModule } from '@core/database/database.module'
import { SystemSettingModule } from '@core/modules/configuration/system-setting/system-setting.module'
import { ManagedStorageModule } from '@core/modules/platform/managed-storage/managed-storage.module'
import { RedisModule } from '@core/redis/redis.module'
import { Module } from '@tsuki-hono/common'

import { ManifestSyncModule } from '../../manifest-sync/manifest-sync.module'
import { PhotoCommitRecorder } from '../storage/photo-commit-recorder'
import { StorageClientFactory } from '../storage/storage-client.factory'
import { PhotoAssetDeletionService } from './photo-asset-deletion.service'
import { StorageDeletionQueue } from './storage-deletion.queue'
import { StorageDeletionOutboxService } from './storage-deletion-outbox.service'

@Module({
  imports: [
    DatabaseModule,
    RedisModule,
    TaskQueueModule,
    SystemSettingModule,
    ManagedStorageModule,
    ManifestSyncModule,
  ],
  providers: [
    PhotoAssetDeletionService,
    PhotoCommitRecorder,
    StorageClientFactory,
    StorageDeletionOutboxService,
    StorageDeletionQueue,
  ],
})
export class StorageDeletionModule {}
