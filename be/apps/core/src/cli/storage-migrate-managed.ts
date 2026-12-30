import type { StorageConfig, StorageObject, StorageProvider } from '@afilmory/builder'
import { StorageFactory } from '@afilmory/builder/storage/index.js'
import type { ManagedStorageConfig, RemoteStorageConfig } from '@afilmory/builder/storage/interfaces.js'
import { billingEntitlements, photoAssets, tenants } from '@afilmory/db'
import { createLogger, HttpContext } from '@tsuki-hono/common'
import { and, eq } from 'drizzle-orm'
import type { Context } from 'hono'

import { APP_GLOBAL_PREFIX } from '../app.constants'
import { createConfiguredApp } from '../app.factory'
import { DbAccessor, PgPoolProvider } from '../database/database.provider'
import type { DrizzleDb } from '../database/tokens'
import { SettingService } from '../modules/configuration/setting/setting.service'
import {
  MANAGED_STORAGE_PROVIDER_ID,
  STORAGE_ACTIVE_PROVIDER_SETTING_KEY,
} from '../modules/configuration/setting/storage-provider.constants'
import { SystemSettingService } from '../modules/configuration/system-setting/system-setting.service'
import { ManifestSyncService } from '../modules/content/manifest-sync/manifest-sync.service'
import { inferContentTypeFromKey } from '../modules/content/photo/assets/storage.utils'
import { PhotoStorageService } from '../modules/content/photo/storage/photo-storage.service'
import { BillingEntitlementService } from '../modules/platform/billing/entitlement/billing-entitlement.service'
import { ManagedStorageProvider } from '../modules/platform/managed-storage/managed-storage.provider'
import { ManagedStorageService } from '../modules/platform/managed-storage/managed-storage.service'
import { TenantService } from '../modules/platform/tenant/tenant.service'
import { RedisProvider } from '../redis/redis.provider'
import type { StorageMigrateManagedCliOptions } from './storage-migrate-managed.helper'
import {
  collectReachableKeys,
  describePlanLossOnProjection,
  planObjectCopies,
  rewriteManifestUrls,
  STORAGE_MIGRATE_MANAGED_COMMAND,
} from './storage-migrate-managed.helper'

const logger = createLogger('CLI:StorageMigrateManaged')

type Services = {
  db: ReturnType<DbAccessor['get']>
  settings: SettingService
  systemSettings: SystemSettingService
  photoStorage: PhotoStorageService
  manifestSync: ManifestSyncService
  managedStorage: ManagedStorageService
  billingEntitlements: BillingEntitlementService
}

/**
 * Moves a tenant's photos from its own (BYO) storage onto platform managed storage:
 * copies the objects its photo records reach (originals, live photo videos, thumbnails and other
 * manifest urls - nothing else from the source bucket), points each manifest at the copies,
 * records them against the managed quota, and switches the tenant's active provider to `managed`.
 * The source storage is left as is. A run that stops before switching removes what it copied.
 * Rerunning skips objects already copied and manifests already pointing at managed storage.
 */
export async function handleStorageMigrateManagedCli(options: StorageMigrateManagedCliOptions): Promise<void> {
  const app = await createConfiguredApp({ globalPrefix: APP_GLOBAL_PREFIX })
  const container = app.getContainer()
  const poolProvider = container.resolve(PgPoolProvider)
  const redisProvider = container.resolve(RedisProvider)

  try {
    const tenantService = container.resolve(TenantService)
    const { tenant } = await tenantService.getBySlug(options.tenantSlug)
    const services: Services = {
      db: container.resolve(DbAccessor).get(),
      settings: container.resolve(SettingService),
      systemSettings: container.resolve(SystemSettingService),
      photoStorage: container.resolve(PhotoStorageService),
      manifestSync: container.resolve(ManifestSyncService),
      managedStorage: container.resolve(ManagedStorageService),
      billingEntitlements: container.resolve(BillingEntitlementService),
    }

    // Storage and billing services read the tenant from AsyncLocalStorage, which only a request fills.
    const honoContext = {
      req: { method: 'POST', path: `/cli/${STORAGE_MIGRATE_MANAGED_COMMAND}` },
    } as unknown as Context
    await HttpContext.run(honoContext, async () => {
      HttpContext.assign({ tenant: { tenant } })
      await migrateTenant(tenant.id, options, services)
    })
  }
  finally {
    await app.close(STORAGE_MIGRATE_MANAGED_COMMAND)
    try {
      await poolProvider.getPool().end()
    }
    catch (error) {
      logger.warn(`Failed to close PostgreSQL pool cleanly: ${String(error)}`)
    }
    try {
      redisProvider.getClient().disconnect()
    }
    catch (error) {
      logger.warn(`Failed to disconnect Redis client cleanly: ${String(error)}`)
    }
  }
}

async function migrateTenant(tenantId: string, options: StorageMigrateManagedCliOptions, services: Services) {
  const { db, settings, systemSettings, photoStorage } = services
  const label = options.dryRun ? '[dry run] ' : ''

  const activeProviderId = (await settings.get(STORAGE_ACTIVE_PROVIDER_SETTING_KEY, { tenantId }))?.trim()
  const sourceProvider = await settings.getActiveStorageProvider({ tenantId })
  const managedProvider = await systemSettings.getManagedStorageProvider()
  if (!managedProvider) {
    throw new Error('Managed storage is not configured (system.storage.managed.provider).')
  }

  const rows = await db.select().from(photoAssets).where(eq(photoAssets.tenantId, tenantId))
  const sourceRows = rows.filter(row => row.storageProvider !== MANAGED_STORAGE_PROVIDER_ID)

  if (activeProviderId === MANAGED_STORAGE_PROVIDER_ID && sourceRows.length === 0) {
    logger.info(
      `Tenant ${options.tenantSlug} already uses managed storage for all ${rows.length} photos. Nothing to do.`,
    )
    return
  }
  if (!sourceProvider) {
    throw new Error(
      `Tenant ${options.tenantSlug} has ${sourceRows.length} photos outside managed storage but no active BYO provider to copy them from.`,
    )
  }

  // The switch projects entitlements to grant the storage plan; refuse before touching anything if
  // that would silently drop the tenant's application plan.
  const [tenantRow] = await db.select({ planId: tenants.planId }).from(tenants).where(eq(tenants.id, tenantId))
  const entitledPlans = await db
    .select({ value: billingEntitlements.value })
    .from(billingEntitlements)
    .where(
      and(
        eq(billingEntitlements.tenantId, tenantId),
        eq(billingEntitlements.kind, 'application_plan'),
        eq(billingEntitlements.status, 'active'),
      ),
    )
  const planLoss = describePlanLossOnProjection(
    tenantRow?.planId ?? 'free',
    entitledPlans.map(row => row.value),
  )
  if (planLoss) {
    throw new Error(planLoss)
  }

  const sourceConfig = photoStorage.mapProviderToStorageConfig(sourceProvider)
  const targetConfig: ManagedStorageConfig = {
    provider: 'managed',
    providerKey: managedProvider.id,
    tenantId,
    upstream: photoStorage.mapProviderToStorageConfig(managedProvider) as RemoteStorageConfig,
    basePrefix: null,
  }
  const source = StorageFactory.createProvider(sourceConfig as StorageConfig)
  const target: StorageProvider = new ManagedStorageProvider(targetConfig)

  logger.info(
    `${label}Tenant ${options.tenantSlug} (${tenantId}): ${sourceProvider.type} provider "${sourceProvider.name}" -> managed "${managedProvider.name}" (${managedProvider.type}); ${rows.length} photos, ${sourceRows.length} still on the source.`,
  )

  // 1. Copy the objects photo records reach, and nothing else.
  const [sourceObjects, targetObjects] = await Promise.all([source.listAllFiles(), target.listAllFiles()])
  const keyBySourceUrl = new Map<string, string>()
  for (const object of sourceObjects) {
    if (object.key) {
      keyBySourceUrl.set(await Promise.resolve(source.generatePublicUrl(object.key)), object.key)
    }
  }
  const reachableKeys = collectReachableKeys(sourceRows, url => keyBySourceUrl.get(url) ?? null)
  const plan = planObjectCopies(sourceObjects, targetObjects, reachableKeys)
  logger.info(
    `${label}Photo records reach ${reachableKeys.size} of the ${sourceObjects.length} source objects (${formatBytes(plan.totalBytes)}); ${plan.alreadyPresent.length} already on managed storage, ${plan.toCopy.length} to copy (${formatBytes(plan.bytesToCopy)}).`,
  )

  const copiedThisRun: string[] = []
  let switched = false
  try {
    if (!options.dryRun) {
      await copyObjects(source, target, plan.toCopy, options.concurrency, copiedThisRun)
    }

    // 2. Map every source url to the url of its copy, and every managed url to itself.
    const copiedObjects = options.dryRun
      ? Array.from(reachableKeys, key => ({ key, size: undefined }))
      : await target.listAllFiles()
    const copiedSizes = new Map<string, number | null>(
      copiedObjects.map(object => [object.key, object.size ?? null] as const),
    )
    const copiedKeys = new Set(copiedSizes.keys())
    const missingOnTarget = [...reachableKeys].filter(key => key && !key.endsWith('/') && !copiedKeys.has(key))
    if (missingOnTarget.length > 0) {
      throw new Error(
        `${missingOnTarget.length} objects are still missing on managed storage, e.g. ${missingOnTarget[0]}. Rerun to retry.`,
      )
    }
    const urlMap = new Map<string, string>()
    for (const key of copiedKeys) {
      const targetUrl = await Promise.resolve(target.generatePublicUrl(key))
      urlMap.set(targetUrl, targetUrl)
      urlMap.set(await Promise.resolve(source.generatePublicUrl(key)), targetUrl)
    }

    // 3. Rewrite manifests.
    const updates: Array<{ row: (typeof rows)[number], manifest: (typeof rows)[number]['manifest'] }> = []
    const unresolved: string[] = []
    for (const row of rows) {
      const result = rewriteManifestUrls(row.manifest.data, url => urlMap.get(url) ?? null)
      if (result.unresolved.length > 0) {
        unresolved.push(...result.unresolved.map(url => `${row.photoId}: ${url}`))
        continue
      }
      if (result.changed || row.storageProvider !== MANAGED_STORAGE_PROVIDER_ID) {
        updates.push({ row, manifest: { ...row.manifest, data: result.item } })
      }
    }
    if (unresolved.length > 0) {
      throw new Error(
        `${unresolved.length} manifest urls have no copied object behind them:\n  ${unresolved.slice(0, 20).join('\n  ')}`,
      )
    }
    logger.info(`${label}${updates.length} photo records to point at managed storage.`)
    for (const { row, manifest } of updates.slice(0, 3)) {
      logger.info(`${label}  ${row.photoId}: ${row.manifest.data.originalUrl} -> ${manifest.data.originalUrl}`)
    }

    if (options.dryRun) {
      logger.info(
        `${label}Would grant the managed storage plan and set ${STORAGE_ACTIVE_PROVIDER_SETTING_KEY}=managed. No changes made.`,
      )
      return
    }

    await switchTenantToManaged(tenantId, updates, targetConfig, copiedSizes, services, () => {
      switched = true
    })
  }
  catch (error) {
    if (!switched && copiedThisRun.length > 0) {
      await discardCopies(target, copiedThisRun)
    }
    throw error
  }
  logger.info(
    `Tenant ${options.tenantSlug} now serves ${rows.length} photos from managed storage. The source storage was not touched.`,
  )
}

async function switchTenantToManaged(
  tenantId: string,
  updates: Array<{ row: typeof photoAssets.$inferSelect, manifest: (typeof photoAssets.$inferSelect)['manifest'] }>,
  targetConfig: ManagedStorageConfig,
  copiedSizes: Map<string, number | null>,
  services: Services,
  onSwitched: () => void,
) {
  const { db, settings, photoStorage, manifestSync, managedStorage, billingEntitlements } = services
  const now = new Date().toISOString()
  const providerKey = targetConfig.providerKey ?? targetConfig.upstream.provider

  // Managed storage only resolves for a tenant holding a storage plan; projecting grants the default one.
  await billingEntitlements.projectTenant(tenantId)

  const changes = await db.transaction(async (tx) => {
    const saved: Array<typeof photoAssets.$inferSelect> = []
    for (const { row, manifest } of updates) {
      const [updated] = await tx
        .update(photoAssets)
        .set({ manifest, storageProvider: MANAGED_STORAGE_PROVIDER_ID, updatedAt: now })
        .where(eq(photoAssets.id, row.id))
        .returning()
      if (updated)
        saved.push(updated)
      // The quota references commit with the rows that now point at managed storage.
      await recordReferencesOn(
        tx as unknown as DrizzleDb,
        row,
        tenantId,
        providerKey,
        targetConfig,
        copiedSizes,
        managedStorage,
      )
    }
    return await manifestSync.recordDraftsOn(
      tx,
      tenantId,
      saved.map(record => ({ operation: 'upsert' as const, record, publicUrl: record.manifest.data.originalUrl })),
    )
  })
  onSwitched()
  manifestSync.emitChanged(tenantId, changes)

  await settings.set(STORAGE_ACTIVE_PROVIDER_SETTING_KEY, MANAGED_STORAGE_PROVIDER_ID, { tenantId, isSensitive: false })

  const usage = await managedStorage.getUsageTotals(providerKey, tenantId)
  await managedStorage.recordUsageSnapshot({
    tenantId,
    providerKey,
    operation: STORAGE_MIGRATE_MANAGED_COMMAND,
    ...usage,
  })

  const resolved = await photoStorage.resolveConfigForTenant(tenantId)
  if (resolved.storageConfig.provider !== 'managed') {
    throw new Error(
      `Tenant still resolves to ${resolved.storageConfig.provider} storage after the switch; check its storage plan.`,
    )
  }
}

async function recordReferencesOn(
  executor: DrizzleDb,
  row: typeof photoAssets.$inferSelect,
  tenantId: string,
  providerKey: string,
  targetConfig: ManagedStorageConfig,
  copiedSizes: Map<string, number | null>,
  managedStorage: ManagedStorageService,
) {
  const { data } = row.manifest
  const references = [
    { storageKey: row.storageKey, size: row.size, referenceType: 'photo.asset' },
    ...(data.video?.type === 'live-photo'
      ? [
          {
            storageKey: data.video.s3Key,
            size: copiedSizes.get(data.video.s3Key) ?? null,
            referenceType: 'photo.asset.video',
          },
        ]
      : []),
  ]
  for (const reference of references) {
    await managedStorage.upsertFileReference(
      {
        tenantId,
        providerKey,
        storageProvider: targetConfig.upstream.provider,
        storageKey: reference.storageKey,
        size: reference.size ?? null,
        contentType: inferContentTypeFromKey(reference.storageKey) ?? null,
        referenceType: reference.referenceType,
        referenceId: data.id,
      },
      executor,
    )
  }
}

async function copyObjects(
  source: StorageProvider,
  target: StorageProvider,
  objects: StorageObject[],
  concurrency: number,
  copied: string[],
) {
  let done = 0
  let next = 0
  const failures: string[] = []
  const worker = async () => {
    while (next < objects.length) {
      const object = objects[next++]!
      try {
        const buffer = await source.getFile(object.key)
        if (!buffer)
          throw new Error('not found on source')
        await target.uploadFile(object.key, buffer, { contentType: inferContentTypeFromKey(object.key) })
        copied.push(object.key)
      }
      catch (error) {
        failures.push(`${object.key}: ${String(error)}`)
      }
      done++
      if (done % 25 === 0 || done === objects.length) {
        logger.info(`Copied ${done}/${objects.length}`)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, objects.length) }, worker))
  if (failures.length > 0) {
    throw new Error(
      `${failures.length} objects failed to copy. Rerun to retry:\n  ${failures.slice(0, 20).join('\n  ')}`,
    )
  }
}

/** Removes what an aborted run copied, so it does not stay on managed storage without a record. */
async function discardCopies(target: StorageProvider, keys: readonly string[]) {
  const leftovers: string[] = []
  for (const key of keys) {
    try {
      await target.deleteFile(key)
    }
    catch (error) {
      leftovers.push(`${key}: ${String(error)}`)
    }
  }
  logger.warn(
    `Migration stopped before switching; removed ${keys.length - leftovers.length} of ${keys.length} objects it copied.`,
  )
  if (leftovers.length > 0) {
    logger.error(
      `${leftovers.length} copied objects could not be removed from managed storage and have no record; delete them or rerun:\n  ${leftovers.join('\n  ')}`,
    )
  }
}

function formatBytes(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(2)} GiB`
}
