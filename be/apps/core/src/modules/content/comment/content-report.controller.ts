import { TenantRoles } from '@core/guards/roles.decorator'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { Body, Controller, Get, Param, Post, Query } from '@tsuki-hono/common'

import { ListContentReportsQueryDto, ResolveContentReportDto } from './content-report.dto'
import { ContentReportService } from './content-report.service'

@Controller('content-reports')
@TenantRoles('admin')
export class ContentReportController {
  constructor(private readonly contentReports: ContentReportService) {}

  @Get('/')
  async list(@Query() query: ListContentReportsQueryDto) {
    const tenant = requireTenantContext()
    return { reports: await this.contentReports.list(tenant.tenant.id, query) }
  }

  @Post('/:id/resolve')
  async resolve(@Param('id') reportId: string, @Body() body: ResolveContentReportDto) {
    const tenant = requireTenantContext()
    return await this.contentReports.resolve(tenant.tenant.id, reportId, body.action)
  }
}
