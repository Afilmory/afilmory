import {
  authSessions,
  commentReactions,
  comments,
  photoAssets,
  reactions,
  settings,
  tenantDomains,
  tenantMemberships,
  tenants,
} from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import type { DrizzleDb } from '@core/database/tokens'
import { BizException, ErrorCode } from '@core/errors'
import { SystemSettingService } from '@core/modules/configuration/system-setting/system-setting.service'
import { StorageDeletionQueue } from '@core/modules/content/photo/deletion/storage-deletion.queue'
import { StorageDeletionOutboxService } from '@core/modules/content/photo/deletion/storage-deletion-outbox.service'
import { ROOT_TENANT_SLUG } from '@core/modules/platform/tenant/tenant.constants'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

@injectable()
export class DataManagementService {
  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly systemSettingService: SystemSettingService,
    private readonly outbox: StorageDeletionOutboxService,
    private readonly queue: StorageDeletionQueue,
  ) {}

  async deleteTenantAccount(): Promise<{ deletedTenantId: string }> {
    const tenant = requireTenantContext()
    const tenantId = tenant.tenant.id

    await this.deleteTenantWithMetadata({
      tenantId,
      tenantSlug: tenant.tenant.slug,
      status: tenant.tenant.status,
    })

    return { deletedTenantId: tenantId }
  }

  async deleteTenantAccountById(tenantId: string): Promise<{ deletedTenantId: string }> {
    const db = this.dbAccessor.get()
    const [record] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)

    if (!record) {
      throw new BizException(ErrorCode.TENANT_NOT_FOUND)
    }

    await this.deleteTenantWithMetadata({
      tenantId,
      tenantSlug: record.slug,
      status: record.status,
    })

    return { deletedTenantId: tenantId }
  }

  /**
   * Schedules the purge of everything a tenant has on managed storage, on the transaction that
   * deletes the tenant. One entry per managed provider ever configured, since a tenant may still
   * have files under one that is no longer active. The outbox worker deletes every version under the
   * tenant prefix, without listing caps, fails unless the prefix ends up empty, and retries.
   */
  async scheduleManagedStoragePurgeOn(executor: DrizzleDb, tenantId: string): Promise<string[]> {
    const providers = await this.systemSettingService.listManagedStorageProviders()
    return await this.outbox.enqueueOn(
      executor,
      providers.map(provider => ({
        tenantId,
        storageProvider: 'managed',
        providerKey: provider.id,
        objectKind: 'prefix' as const,
        storageKey: '',
        reason: 'tenant.purge' as const,
      })),
    )
  }

  /** Starts the purges scheduled by `scheduleManagedStoragePurgeOn` once their transaction committed. */
  async startPurges(entryIds: readonly string[]): Promise<void> {
    await this.queue.enqueue(entryIds)
  }

  private assertTenantDeletable(tenantSlug: string | null, status: string): void {
    if (!tenantSlug) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: '当前租户缺少 slug，无法删除账户。',
      })
    }

    if (tenantSlug === ROOT_TENANT_SLUG || status === 'pending') {
      throw new BizException(ErrorCode.AUTH_FORBIDDEN, {
        message: '系统租户或未完成初始化的工作区无法通过此操作删除。',
      })
    }
  }

  private async deleteTenantWithMetadata(options: { tenantId: string, tenantSlug: string | null, status: string }) {
    this.assertTenantDeletable(options.tenantSlug, options.status)

    const db = this.dbAccessor.get()

    const purgeIds = await db.transaction(async (tx) => {
      await tx.delete(photoAssets).where(eq(photoAssets.tenantId, options.tenantId))
      await tx.delete(reactions).where(eq(reactions.tenantId, options.tenantId))
      await tx.delete(settings).where(eq(settings.tenantId, options.tenantId))
      await tx.delete(tenantDomains).where(eq(tenantDomains.tenantId, options.tenantId))

      await tx.delete(comments).where(eq(comments.tenantId, options.tenantId))
      await tx.delete(commentReactions).where(eq(commentReactions.tenantId, options.tenantId))

      await tx
        .update(authSessions)
        .set({ activeTenantId: null, updatedAt: new Date().toISOString() })
        .where(eq(authSessions.activeTenantId, options.tenantId))
      await tx.delete(tenantMemberships).where(eq(tenantMemberships.tenantId, options.tenantId))
      await tx.delete(tenants).where(eq(tenants.id, options.tenantId))
      // Quota references go with the tenant (cascade); its files go through the outbox.
      return await this.scheduleManagedStoragePurgeOn(tx as unknown as DrizzleDb, options.tenantId)
    })
    await this.startPurges(purgeIds)
  }
}
