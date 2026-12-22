import { describe, expect, it } from 'vitest'

import { AgentBillingController } from './agent-billing.controller'

function createController(stored: Record<string, unknown>) {
  return new AgentBillingController(
    {
      getMany: async (keys: string[]) => Object.fromEntries(keys.map(key => [key, stored[key] ?? null])),
    } as never,
    { getManagedStorageProvider: async () => ({ id: 's3', config: { secretAccessKey: 'storage-secret' } }) } as never,
    { getPublicPlanSummaries: async () => [{ planId: 'free' }] } as never,
    { getPlanSummaries: async () => [{ id: 'managed-1gb' }] } as never,
    { isConfigured: () => true } as never,
    { isConfigured: () => false } as never,
  )
}

describe('agentBillingController', () => {
  it('separates what is stored in the database from what customers see', async () => {
    const report = await createController({
      'system.billing.planOverrides': { free: { libraryItemLimit: 500 } },
    }).getConfig()

    expect(report).toMatchObject({
      overrides: {
        planQuotas: { free: { libraryItemLimit: 500 } },
        storagePlanCatalog: null,
      },
      plans: [{ planId: 'free' }],
      storagePlans: [{ id: 'managed-1gb' }],
      managedStorageConfigured: true,
      payments: { creem: true, appStore: false },
    })
  })

  it('never returns secrets', async () => {
    const report = await createController({
      'system.auth.oauth.github.clientSecret': 'oauth-secret',
      'system.storage.managed.providers': '[{"secretAccessKey":"storage-secret"}]',
    }).getConfig()

    expect(JSON.stringify(report)).not.toMatch(/secret/i)
  })
})
