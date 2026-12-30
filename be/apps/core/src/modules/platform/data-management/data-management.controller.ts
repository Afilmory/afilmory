import { TenantRoles } from '@core/guards/roles.decorator'
import { Controller, Delete } from '@tsuki-hono/common'

import { DataManagementService } from './data-management.service'

@Controller('data-management')
@TenantRoles('admin')
export class DataManagementController {
  constructor(private readonly dataManagementService: DataManagementService) {}

  @Delete('account')
  @TenantRoles('owner')
  async deleteTenantAccount() {
    return await this.dataManagementService.deleteTenantAccount()
  }
}
