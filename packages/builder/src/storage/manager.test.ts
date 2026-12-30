import { Buffer } from 'node:buffer'

import { afterEach, describe, expect, it } from 'vitest'

import type { LogMessage } from '../logger/index.js'
import { setLogListener } from '../logger/index.js'
import { StorageFactory } from './factory'
import type { StorageObject, StorageProvider } from './interfaces'
import { StorageManager } from './manager'

function managerListing(keys: string[]): StorageManager {
  const objects: StorageObject[] = keys.map(key => ({ key, size: 1 }))
  StorageFactory.registerProvider(
    'local',
    () => ({ listImages: async () => objects, listAllFiles: async () => objects }) as unknown as StorageProvider,
  )
  return new StorageManager({ provider: 'local', basePath: '/tmp/afilmory-storage-manager-test' })
}

describe('storageManager listing', () => {
  it('skips the builder\'s own .afilmory files, so generated OG cards and thumbnails are never imported as photos', async () => {
    const manager = managerListing([
      'trip/a.jpg',
      '.afilmory/og-images/abc.jpg',
      'photos/.afilmory/og-images/def.jpg',
      '.afilmory/thumbnails/abc.jpg',
      'notafilmory/b.jpg',
    ])

    const expected = ['trip/a.jpg', 'notafilmory/b.jpg']
    expect((await manager.listImages()).map(object => object.key)).toEqual(expected)
    expect((await manager.listAllFiles()).map(object => object.key)).toEqual(expected)
  })
})

describe('storageManager moveFile fallback', () => {
  afterEach(() => {
    setLogListener(null)
  })

  it('reports a copy it could not roll back instead of silently leaving a duplicate', async () => {
    StorageFactory.registerProvider(
      'local',
      () =>
        ({
          getFile: async () => Buffer.from('photo'),
          uploadFile: async (key: string) => ({ key, size: 5 }),
          deleteFile: async (key: string) => {
            throw new Error(`cannot delete ${key}`)
          },
        }) as unknown as StorageProvider,
    )
    const manager = new StorageManager({ provider: 'local', basePath: '/tmp/afilmory-storage-manager-test' })
    const logs: LogMessage[] = []
    setLogListener(message => logs.push(message), { forwardToConsole: false })

    await expect(manager.moveFile('a.jpg', 'tag/a.jpg')).rejects.toThrow('cannot delete a.jpg')

    expect(logs).toEqual([
      expect.objectContaining({ level: 'error', args: expect.arrayContaining([expect.stringContaining('tag/a.jpg')]) }),
    ])
  })
})
