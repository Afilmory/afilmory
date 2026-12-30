import type { StorageConfig } from '@afilmory/builder'
import { StorageManager } from '@afilmory/builder/storage/index.js'
import { injectable } from 'tsyringe'

/** Creates the storage client for a config; a seam so tests can stand in a fake bucket. */
@injectable()
export class StorageClientFactory {
  create(config: StorageConfig): StorageManager {
    return new StorageManager(config)
  }
}
