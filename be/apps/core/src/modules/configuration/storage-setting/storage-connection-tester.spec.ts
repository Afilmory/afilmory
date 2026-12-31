import 'reflect-metadata'

import { StorageFactory } from '@afilmory/builder/storage/index.js'
import { STORAGE_PROVIDER_SECRET_PLACEHOLDER } from '@afilmory/utils'
import { BizException, ErrorCode } from '@core/errors'
import { beforeEach, describe, expect, it } from 'vitest'

import { StorageConnectionTester } from './storage-connection-tester.service'

const SAVED = [{ id: 'p1', name: 'Bucket', type: 's3', config: { bucket: 'photos', secretAccessKey: 'real-secret' } }]

function createTester(options: { failWith?: Error } = {}) {
  const reads: Array<{ key: string, config: unknown }> = []
  StorageFactory.registerProvider(
    'connection-test-fake',
    config =>
      ({
        getFile: async (key: string) => {
          reads.push({ key, config })
          if (options.failWith) {
            throw options.failWith
          }
          return null
        },
      }) as never,
  )
  const settings = {
    getStorageProvidersRaw: async ({ tenantId }: { tenantId: string }) => (tenantId === 'tenant-1' ? SAVED : []),
  }
  const photoStorage = {
    mapProviderToStorageConfig: (provider: { config: Record<string, string> }) => ({
      provider: 'connection-test-fake',
      ...provider.config,
    }),
  }
  const tester = new StorageConnectionTester(settings as never, photoStorage as never)
  return { tester, reads }
}

describe('storageConnectionTester', () => {
  let harness: ReturnType<typeof createTester>
  beforeEach(() => {
    harness = createTester()
  })

  it('reads a random key through the saved provider of that id', async () => {
    const result = await harness.tester.checkSavedProvider('tenant-1', 'p1')

    expect(result).toEqual({ connected: true, message: null })
    expect(harness.reads).toHaveLength(1)
    expect(harness.reads[0].key.startsWith('.afilmory-connection-test/')).toBe(true)
    expect(harness.reads[0].config).toMatchObject({ bucket: 'photos', secretAccessKey: 'real-secret' })
  })

  it('reports the storage error inline instead of throwing', async () => {
    const { tester } = createTester({ failWith: new Error('Access Denied') })

    expect(await tester.checkSavedProvider('tenant-1', 'p1')).toEqual({ connected: false, message: 'Access Denied' })
  })

  it('rejects a provider id the workspace does not have', async () => {
    const error = await harness.tester.checkSavedProvider('tenant-1', 'nope').catch(error_ => error_)

    expect(error).toBeInstanceOf(BizException)
    expect((error as BizException).code).toBe(ErrorCode.COMMON_NOT_FOUND)
  })

  it('fills secret placeholders from the saved provider before connecting', async () => {
    await harness.tester.assertConnection('tenant-1', {
      id: 'p1',
      name: 'Bucket',
      type: 's3',
      config: { bucket: 'photos-2', secretAccessKey: STORAGE_PROVIDER_SECRET_PLACEHOLDER },
    })

    expect(harness.reads[0].config).toMatchObject({ bucket: 'photos-2', secretAccessKey: 'real-secret' })
  })
})
