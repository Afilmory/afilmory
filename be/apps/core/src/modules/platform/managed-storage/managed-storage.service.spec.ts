import { describe, expect, it, vi } from 'vitest'

import { ManagedStorageService } from './managed-storage.service'

function createService() {
  const sets: Array<Record<string, unknown>> = []
  const db = {
    update: vi.fn(() => ({
      set: (values: Record<string, unknown>) => {
        sets.push(values)
        return { where: vi.fn().mockResolvedValue(undefined) }
      },
    })),
  }
  const service = new ManagedStorageService({ get: () => db } as never)
  return { service, db, sets }
}

describe('managedStorageService.renameFileReferences', () => {
  it('moves each reference to its new storage key', async () => {
    const { service, sets } = createService()

    await service.renameFileReferences('b2', 'tenant-1', [
      { from: 'a/IMG_1.HEIC', to: 'tag/IMG_1.HEIC' },
      { from: '/a/IMG_1.mov', to: 'tag/IMG_1.mov' },
    ])

    expect(sets.map(values => values.storageKey)).toEqual(['tag/IMG_1.HEIC', 'tag/IMG_1.mov'])
  })

  it('skips keys that did not change or are empty', async () => {
    const { service, db } = createService()

    await service.renameFileReferences('b2', 'tenant-1', [
      { from: 'same.jpg', to: 'same.jpg' },
      { from: '', to: 'x.jpg' },
    ])

    expect(db.update).not.toHaveBeenCalled()
  })
})
