import { photoSyncRuns } from '@afilmory/db'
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
  it('returns the latest 20 runs of the workspace, newest first', async () => {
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
    const calls: { table?: unknown, limit?: number, orderBy?: number } = {}
    const db = {
      select: () => ({
        from: (table: unknown) => {
          calls.table = table
          return {
            where: () => ({
              orderBy: (...order: unknown[]) => {
                calls.orderBy = order.length
                return {
                  limit: async (limit: number) => {
                    calls.limit = limit
                    return rows
                  },
                }
              },
            }),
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
