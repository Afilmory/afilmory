import { photoSyncRuns } from '@afilmory/db'
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it, vi } from 'vitest'

import { DataSyncService } from './data-sync.service'

vi.mock('@core/modules/platform/tenant/tenant.context', () => ({
  requireTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
}))

const summary = {
  storageObjects: 3,
  databaseRecords: 2,
  inserted: 1,
  updated: 0,
  deleted: 0,
  conflicts: 0,
  skipped: 0,
  errors: 0,
}

describe('dataSyncService.listRuns', () => {
  it('returns the latest 20 import runs of the workspace (no dry runs), newest first', async () => {
    const rows = [
      {
        id: 'run-2',
        tenantId: 'tenant-1',
        dryRun: false,
        summary,
        actionsCount: 1,
        startedAt: '2026-12-31T00:00:00.000Z',
        completedAt: '2026-12-31T00:01:00.000Z',
        createdAt: '2026-12-31T00:01:00.000Z',
        updatedAt: '2026-12-31T00:01:00.000Z',
      },
    ]
    const calls: { table?: unknown, limit?: number, orderBy?: number, where?: unknown } = {}
    const db = {
      select: () => ({
        from: (table: unknown) => {
          calls.table = table
          return {
            where: (condition: unknown) => {
              calls.where = condition
              return {
                orderBy: (...order: unknown[]) => {
                  calls.orderBy = order.length
                  return {
                    limit: async (limit: number) => {
                      calls.limit = limit
                      return rows
                    },
                  }
                },
              }
            },
          }
        },
      }),
    }
    const service = new DataSyncService(
      {} as never,
      { get: () => db } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    )

    const runs = await service.listRuns()

    expect(calls.table).toBe(photoSyncRuns)
    expect(calls.limit).toBe(20)
    expect(calls.orderBy).toBeGreaterThan(0)
    // Previews (dry runs) are filtered in SQL so they cannot crowd out real imports.
    const where = new PgDialect().sqlToQuery(calls.where as never)
    expect(where.sql).toContain('"photo_sync_run"."dry_run" = $2')
    expect(where.params).toEqual(['tenant-1', false])
    expect(runs).toEqual([
      {
        id: 'run-2',
        dryRun: false,
        summary,
        actionsCount: 1,
        startedAt: '2026-12-31T00:00:00.000Z',
        completedAt: '2026-12-31T00:01:00.000Z',
      },
    ])
  })
})
