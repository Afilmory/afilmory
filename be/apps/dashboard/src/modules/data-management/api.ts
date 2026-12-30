import { coreApi } from '~/lib/api-client'

type DeleteTenantAccountResponse = {
  deletedTenantId: string
}

export async function deleteTenantAccount() {
  return await coreApi<DeleteTenantAccountResponse>('/data-management/account', {
    method: 'DELETE',
  })
}
