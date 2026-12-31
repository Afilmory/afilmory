import { coreApi } from '~/lib/api-client'

import type { StorageProviderFormSchema, StorageSettingEntry } from './types'

const STORAGE_SETTINGS_ENDPOINT = '/storage/settings'

export async function getStorageSettings(keys: readonly string[]) {
  return await coreApi<{
    keys: string[]
    values: Record<string, string | null>
  }>(`${STORAGE_SETTINGS_ENDPOINT}/batch`, {
    method: 'POST',
    body: { keys },
  })
}

export async function updateStorageSettings(entries: readonly StorageSettingEntry[]) {
  return await coreApi<{ updated: readonly StorageSettingEntry[] }>(`${STORAGE_SETTINGS_ENDPOINT}`, {
    method: 'POST',
    body: { entries },
  })
}

export type StorageConnectionResult = { connected: boolean, message: string | null }

/** Reads a random key through a saved provider; the storage error comes back in `message`. */
export async function testStorageConnection(providerId: string) {
  return await coreApi<StorageConnectionResult>(`${STORAGE_SETTINGS_ENDPOINT}/test`, {
    method: 'POST',
    body: { providerId },
  })
}

export async function getStorageProviderFormSchema(): Promise<StorageProviderFormSchema> {
  const response = await coreApi<{ providerForm: StorageProviderFormSchema }>(`${STORAGE_SETTINGS_ENDPOINT}/ui-schema`)
  return response.providerForm
}
