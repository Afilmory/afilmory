import { StorageFactory } from '@afilmory/builder/storage/index.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PhotoWorld } from '../../../testing/fake-photo-world'
import { createPhotoWorld } from '../../../testing/fake-photo-world'
import { StorageDeletionOutboxService } from '../../content/photo/deletion/storage-deletion-outbox.service'
import { AccountDeletionExecutor } from '../account-deletion/account-deletion-executor.service'
import { DataManagementService } from './data-management.service'

vi.mock('@afilmory/env', () => ({ env: { NODE_ENV: 'test' } }))

const PROVIDERS = [
  { id: 'b2-old', type: 'b2', config: {} },
  { id: 'b2-current', type: 'b2', config: {} },
]
const bucketOf = (providerKey: string, tenantId: string) => `managed-${providerKey}-${tenantId}`

function createDataManagement(world: PhotoWorld) {
  // The managed provider of a tenant is a bucket of its own in the fake world.
  StorageFactory.registerProvider('managed', (config) => {
    const managed = config as unknown as { providerKey: string, tenantId: string }
    return world.storageManager({ provider: bucketOf(managed.providerKey, managed.tenantId) }) as never
  })
  const systemSettingService = {
    getManagedStorageProvider: async () => PROVIDERS[1],
    getManagedStorageProviderById: async (id: string) => PROVIDERS.find(provider => provider.id === id) ?? null,
    listManagedStorageProviders: async () => PROVIDERS,
  }
  const photoStorageService = {
    mapProviderToStorageConfig: () => ({ provider: 'b2' }),
    resolveStorageConfigByProviderKey: async (tenantId: string, _storageProvider: string, providerKey: string) => ({
      provider: 'managed',
      providerKey,
      tenantId,
      upstream: { provider: 'b2' },
      basePrefix: null,
    }),
  }
  const storageClientFactory = {
    create: (config: { providerKey: string, tenantId: string }) =>
      world.storageManager({ provider: bucketOf(config.providerKey, config.tenantId) }),
  }
  const outbox = new StorageDeletionOutboxService(
    world.dbAccessor as never,
    photoStorageService as never,
    storageClientFactory as never,
  )
  // Runs the outbox worker, each time as if two more hours (every retry delay) had passed.
  let clock = Date.now()
  const harness = {
    drain: async () => {
      clock += 2 * 60 * 60 * 1000
      await outbox.drainDue({ now: new Date(clock) })
    },
  }
  const service = new DataManagementService(world.dbAccessor as never, systemSettingService as never, outbox, {
    enqueue: async () => {},
  } as never)
  return { service, harness, photoStorageService, storageClientFactory }
}

function seedTenant(world: PhotoWorld, tenantId = 'tenant-1') {
  world.table('tenant').push({ id: tenantId, slug: tenantId, status: 'active' })
  world.put(bucketOf('b2-current', tenantId), 'a.jpg', 'a.mov', '.afilmory/thumbnails/a.jpg')
  world.put(bucketOf('b2-old', tenantId), 'from-before-the-switch.jpg')
}

describe('deleting a workspace purges all of its managed storage', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
    seedTenant(world)
  })

  it('finishes the purge after a storage failure instead of giving up halfway', async () => {
    world.bucket(bucketOf('b2-current', 'tenant-1')).failingDeletes.add('a.mov')
    const { service, harness } = createDataManagement(world)

    await service.deleteTenantAccountById('tenant-1')
    await harness.drain()
    await harness.drain()

    expect(world.table('tenant')).toEqual([])
    expect(world.keys(bucketOf('b2-current', 'tenant-1'))).toEqual([])
  })

  it('purges the workspace under every managed provider it may have used', async () => {
    const { service, harness } = createDataManagement(world)

    await service.deleteTenantAccountById('tenant-1')
    await harness.drain()

    expect(world.keys(bucketOf('b2-current', 'tenant-1'))).toEqual([])
    expect(world.keys(bucketOf('b2-old', 'tenant-1'))).toEqual([])
  })
})

describe('account deletion purges only the workspaces it really deletes', () => {
  let world: PhotoWorld
  beforeEach(() => {
    world = createPhotoWorld()
    seedTenant(world, 'tenant-kept')
    seedTenant(world, 'tenant-gone')
    world.table('account_deletion_request').push({
      id: 'request-1',
      status: 'requested',
      stage: 'revoke_providers',
      attempts: 0,
      nextAttemptAt: null,
      lastErrorCode: null,
      subjectUserId: 'user-1',
      impactSnapshot: {
        joinedWorkspaces: [],
        proofMethods: [],
        subscriptions: [],
        workspaces: [
          { action: 'delete', name: 'Kept', slug: 'tenant-kept', tenantId: 'tenant-kept', transferTo: null },
          { action: 'delete', name: 'Gone', slug: 'tenant-gone', tenantId: 'tenant-gone', transferTo: null },
        ],
      },
    })
    // Someone joined the kept workspace after the request: it is transferred, not deleted.
    world.table('tenant_membership').push({
      tenantId: 'tenant-kept',
      userId: 'user-2',
      role: 'admin',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      email: 'b@example.com',
      name: 'B',
    })
  })

  it('keeps the storage of a workspace handed to a successor and purges the deleted one', async () => {
    const { service, harness } = createDataManagement(world)
    const executor = new AccountDeletionExecutor(
      world.dbAccessor as never,
      { revokeForUser: async () => ({ failed: 0, revoked: 0 }) } as never,
      service,
      { revokeSubscription: async () => {} } as never,
    )

    await executor.process('request-1')
    await harness.drain()

    expect(world.table('account_deletion_request')).toEqual([expect.objectContaining({ status: 'completed' })])
    expect(world.keys(bucketOf('b2-current', 'tenant-kept'))).toEqual(['.afilmory/thumbnails/a.jpg', 'a.jpg', 'a.mov'])
    expect(world.keys(bucketOf('b2-current', 'tenant-gone'))).toEqual([])
    expect(world.keys(bucketOf('b2-old', 'tenant-gone'))).toEqual([])
  })
})
