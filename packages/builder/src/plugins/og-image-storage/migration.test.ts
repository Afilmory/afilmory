import type { Buffer } from 'node:buffer'

import { describe, expect, it, vi } from 'vitest'

import ogImagePlugin from './index'

const logger = {
  main: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  thumbnail: { warn: vi.fn(), debug: vi.fn() },
}

async function setup(contentType?: string) {
  const storageManager = {
    uploadFile: vi.fn(async (key: string, _data: Buffer, _options: { contentType: string }) => ({ key })),
    generatePublicUrl: vi.fn(async (key: string) => `https://cdn.example.com/${key}`),
    addExcludePrefix() {},
  }
  const builder = {
    getStorageConfig: () => ({ provider: 's3', bucket: 'b', region: 'r', accessKeyId: 'k', secretAccessKey: 's' }),
    getStorageManager: () => storageManager,
  }
  const plugin = ogImagePlugin({ enable: true, contentType })
  const runShared = new Map<string, unknown>()
  await plugin.hooks!.onInit!({ builder, config: { user: {} }, logger } as never)
  const options = { isForceMode: false, isForceManifest: false }
  return {
    storageManager,
    async reuse(id: string, ogImageUrl?: string) {
      const item = { id, title: 'T', tags: [], ogImageUrl }
      // The builder's no-change and mixed-build paths emit this hook only.
      await plugin.hooks!.beforeAddManifestItem!({
        builder,
        logger,
        runShared,
        payload: { item, resultType: 'skipped', options, pluginData: {} },
      } as never)
      return item
    },
    async processSkipped(id: string, ogImageUrl?: string) {
      const item = { id, title: 'T', tags: [], ogImageUrl }
      await plugin.hooks!.afterPhotoProcess!({
        builder,
        logger,
        runShared,
        payload: { result: { item, type: 'skipped' }, options, context: { pluginData: {} } },
      } as never)
      await plugin.hooks!.beforeAddManifestItem!({
        builder,
        logger,
        runShared,
        payload: { item, resultType: 'skipped', options, pluginData: {} },
      } as never)
      return item
    },
  }
}

describe('og image format migration', () => {
  it.each(['P.png', 'P.jpeg', 'P.png?v=2', 'P'])('migrates reused manifest entries: %s', async (path) => {
    const { reuse, storageManager } = await setup()
    const item = await reuse('P', `https://cdn.example.com/${path}`)
    expect(storageManager.uploadFile).toHaveBeenCalledTimes(1)
    expect(storageManager.uploadFile.mock.calls[0][2]).toEqual({ contentType: 'image/jpeg' })
    expect(item.ogImageUrl).toBe('https://cdn.example.com/.afilmory/og-images/P.jpg')
  })

  it('generates a missing card instead of publishing a URL without uploading', async () => {
    const { reuse, storageManager } = await setup()
    expect((await reuse('P')).ogImageUrl).toMatch(/P\.jpg$/)
    expect(storageManager.uploadFile).toHaveBeenCalledTimes(1)
  })

  it('preserves current URLs and migrates only stale entries in a mixed library', async () => {
    const { reuse, storageManager } = await setup()
    const current = 'https://cdn.example.com/NEW.JPG?token=existing'
    expect((await reuse('NEW', current)).ogImageUrl).toBe(current)
    expect((await reuse('OLD', 'https://cdn.example.com/OLD.png')).ogImageUrl).toMatch(/OLD\.jpg$/)
    expect(storageManager.uploadFile).toHaveBeenCalledTimes(1)
  })

  it('keeps old URLs on failed uploads so the next build can retry', async () => {
    const { reuse, storageManager } = await setup()
    const old = 'https://cdn.example.com/P.png'
    storageManager.uploadFile.mockRejectedValueOnce(new Error('upload failed'))
    expect((await reuse('P', old)).ogImageUrl).toBe(old)
    expect(storageManager.generatePublicUrl).not.toHaveBeenCalled()
    expect((await reuse('P', old)).ogImageUrl).toMatch(/P\.jpg$/)
    expect(storageManager.uploadFile).toHaveBeenCalledTimes(2)
  })

  it('does not upload twice when both lifecycle hooks run', async () => {
    const { processSkipped, storageManager } = await setup()
    expect((await processSkipped('P', 'https://cdn.example.com/P.png')).ogImageUrl).toMatch(/P\.jpg$/)
    expect(storageManager.uploadFile).toHaveBeenCalledTimes(1)
  })

  it('ignores legacy PNG MIME overrides', async () => {
    const { reuse, storageManager } = await setup('image/png')
    await reuse('P', 'https://cdn.example.com/P.png')
    expect(storageManager.uploadFile.mock.calls[0][2]).toEqual({ contentType: 'image/jpeg' })
  })
})
