import { comments, contentReports } from '@afilmory/db'
import { BizException, ErrorCode } from '@core/errors'
import { describe, expect, it } from 'vitest'

import { ContentReportService } from './content-report.service'

interface UpdateCall {
  table: unknown
  values: Record<string, unknown>
}

function createHarness(report: { id: string, commentId: string | null, status: string } | undefined) {
  const updates: UpdateCall[] = []
  const tx = {
    select: () => ({
      from: () => ({
        where: () => ({ limit: async () => (report ? [report] : []) }),
      }),
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          updates.push({ table, values })
        },
      }),
    }),
  }
  const db = { transaction: async (fn: (t: typeof tx) => Promise<unknown>) => await fn(tx) }
  const service = new ContentReportService({ get: () => db } as never)
  return { service, updates }
}

describe('contentReportService.resolve', () => {
  it('dismisses a report without touching the comment', async () => {
    const { service, updates } = createHarness({ id: 'r1', commentId: 'c1', status: 'pending' })
    const result = await service.resolve('t1', 'r1', 'dismiss')

    expect(result).toEqual({ id: 'r1', status: 'dismissed' })
    expect(updates.filter(u => u.table === comments)).toHaveLength(0)
    expect(updates.find(u => u.table === contentReports)?.values.status).toBe('dismissed')
  })

  it('marks the report actioned and soft-deletes the comment', async () => {
    const { service, updates } = createHarness({ id: 'r1', commentId: 'c1', status: 'pending' })
    const result = await service.resolve('t1', 'r1', 'delete-comment')

    expect(result).toEqual({ id: 'r1', status: 'actioned' })
    const commentUpdate = updates.find(u => u.table === comments)
    expect(commentUpdate?.values.status).toBe('hidden')
    expect(typeof commentUpdate?.values.deletedAt).toBe('string')
    expect(updates.find(u => u.table === contentReports)?.values.status).toBe('actioned')
  })

  it('actions a report whose comment row is already gone', async () => {
    const { service, updates } = createHarness({ id: 'r1', commentId: null, status: 'pending' })
    const result = await service.resolve('t1', 'r1', 'delete-comment')

    expect(result.status).toBe('actioned')
    expect(updates.filter(u => u.table === comments)).toHaveLength(0)
  })

  it('rejects an unknown report and one already resolved', async () => {
    const missing = createHarness(undefined)
    await expect(missing.service.resolve('t1', 'nope', 'dismiss')).rejects.toMatchObject({
      code: ErrorCode.COMMON_NOT_FOUND,
    })

    const resolved = createHarness({ id: 'r1', commentId: 'c1', status: 'dismissed' })
    const error = await resolved.service.resolve('t1', 'r1', 'delete-comment').catch(e => e)
    expect(error).toBeInstanceOf(BizException)
    expect(error.code).toBe(ErrorCode.COMMON_CONFLICT)
    expect(resolved.updates).toHaveLength(0)
  })
})
