import { randomUUID } from 'node:crypto'

import { StorageFactory } from '@afilmory/builder/storage/index.js'
import { STORAGE_PROVIDER_SECRET_PLACEHOLDER } from '@afilmory/utils'
import { BizException, ErrorCode } from '@core/errors'
import { PhotoStorageService } from '@core/modules/content/photo/storage/photo-storage.service'
import { injectable } from 'tsyringe'

import { SettingService } from '../setting/setting.service'
import type { BuilderStorageProvider } from '../setting/storage-provider.utils'

const CONNECTION_TEST_TIMEOUT_MS = 12_000

export type StorageConnectionResult = { connected: true, message: null } | { connected: false, message: string }

/** Proves a storage provider is reachable by reading a random key through it (shared by dashboard and mobile setup). */
@injectable()
export class StorageConnectionTester {
  constructor(
    private readonly settings: SettingService,
    private readonly photoStorage: PhotoStorageService,
  ) {}

  /** Throws when the provider cannot be reached. Secret placeholders are filled from the saved provider of the same id. */
  async assertConnection(tenantId: string, provider: BuilderStorageProvider): Promise<{ connected: true }> {
    const existing = (await this.settings.getStorageProvidersRaw({ tenantId })).find(
      candidate => candidate.id === provider.id,
    )
    const resolvedProvider: BuilderStorageProvider = {
      ...provider,
      config: Object.fromEntries(
        Object.entries(provider.config).map(([key, value]) => [
          key,
          value === STORAGE_PROVIDER_SECRET_PLACEHOLDER ? (existing?.config[key] ?? value) : value,
        ]),
      ),
    }
    const config = this.photoStorage.mapProviderToStorageConfig(resolvedProvider)
    const storage = StorageFactory.createProvider(config)
    await withTimeout(storage.getFile(`.afilmory-connection-test/${randomUUID()}`))
    return { connected: true }
  }

  /** Tests a saved provider by id and reports the outcome instead of throwing (unknown id still throws). */
  async checkSavedProvider(tenantId: string, providerId: string): Promise<StorageConnectionResult> {
    const provider = (await this.settings.getStorageProvidersRaw({ tenantId })).find(
      candidate => candidate.id === providerId,
    )
    if (!provider) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: 'Storage provider not found.' })
    }
    try {
      await this.assertConnection(tenantId, provider)
      return { connected: true, message: null }
    }
    catch (error) {
      const message = error instanceof Error && error.message ? error.message : String(error)
      return { connected: false, message }
    }
  }
}

async function withTimeout<T>(operation: Promise<T>): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error('STORAGE_CONNECTION_TEST_TIMEOUT')), CONNECTION_TEST_TIMEOUT_MS)
    timeoutId.unref?.()
  })
  try {
    return await Promise.race([operation, timeout])
  }
  finally {
    if (timeoutId) {
      clearTimeout(timeoutId)
    }
  }
}
