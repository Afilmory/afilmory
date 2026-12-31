import 'reflect-metadata'

import { describe, expect, it } from 'vitest'

import { BillingOverviewRepository } from './billing-overview.repository'

type Row = { provider: 'creem' | 'app_store', status: string, periodEnd: string | null, cancelAtPeriodEnd: boolean }

/** A db whose subscription query returns the rows newest first, as the repository orders them. */
function createRepository(rowsNewestFirst: Row[]) {
  const chain = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    orderBy: () => chain,
    limit: async (count: number) => rowsNewestFirst.slice(0, count),
    then: (resolve: (rows: Row[]) => unknown, reject?: (error: unknown) => unknown) =>
      Promise.resolve(rowsNewestFirst).then(resolve, reject),
  }
  return new BillingOverviewRepository({ get: () => chain } as never)
}

function row(status: string, provider: Row['provider'] = 'creem'): Row {
  return {
    provider,
    status,
    periodEnd: null,
    cancelAtPeriodEnd: false,
  }
}

describe('billingOverviewRepository.getLatestSubscription', () => {
  it('prefers the newest subscription that still entitles over a newer ended one', async () => {
    const repository = createRepository([row('expired', 'app_store'), row('active', 'creem')])

    expect(await repository.getLatestSubscription('tenant-1')).toEqual(row('active', 'creem'))
  })

  it('counts billing_retry as entitling', async () => {
    const repository = createRepository([row('revoked'), row('billing_retry'), row('active')])

    expect((await repository.getLatestSubscription('tenant-1'))?.status).toBe('billing_retry')
  })

  it('falls back to the newest of any status when none entitles', async () => {
    const repository = createRepository([row('expired', 'app_store'), row('revoked', 'creem')])

    expect(await repository.getLatestSubscription('tenant-1')).toEqual(row('expired', 'app_store'))
  })

  it('returns null when the workspace never subscribed', async () => {
    expect(await createRepository([]).getLatestSubscription('tenant-1')).toBeNull()
  })
})
