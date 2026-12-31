import { AllowPlaceholderTenant } from '@core/decorators/allow-placeholder.decorator'
import { SkipTenantGuard } from '@core/decorators/skip-tenant.decorator'
import { ContextParam, Controller, Get } from '@tsuki-hono/common'
import type { Context } from 'hono'

import { isUnavailableTenant } from '../../platform/tenant/tenant-availability'
import { TenantContextResolver } from '../../platform/tenant/tenant-context-resolver.service'
import { StaticBaseController } from './static-base.controller'
import { StaticControllerUtils } from './static-controller.utils'
import { STATIC_DASHBOARD_BASENAME, StaticDashboardService } from './static-dashboard.service'
import { StaticWebService } from './static-web.service'

@Controller({ bypassGlobalPrefix: true })
export class StaticDashboardController extends StaticBaseController {
  constructor(
    staticWebService: StaticWebService,
    staticDashboardService: StaticDashboardService,
    private readonly tenantContextResolver: TenantContextResolver,
  ) {
    super(staticWebService, staticDashboardService)
  }

  @SkipTenantGuard()
  @AllowPlaceholderTenant()
  @Get(`${STATIC_DASHBOARD_BASENAME}`)
  @Get(`${STATIC_DASHBOARD_BASENAME}/*`)
  async getStaticDashboardIndexWithBasename(@ContextParam() context: Context) {
    const pathname = context.req.path
    const isHtmlRoute = this.isHtmlRoute(pathname)

    const allowTenantlessAccess = isHtmlRoute && this.shouldAllowTenantlessDashboardAccess(pathname)

    const isReservedTenant = StaticControllerUtils.isReservedTenant({ root: false })

    if (isHtmlRoute) {
      if (isReservedTenant) {
        return await StaticControllerUtils.renderTenantRestrictedPage(this.staticDashboardService)
      }
      if (!allowTenantlessAccess && StaticControllerUtils.shouldRenderTenantMissingPage()) {
        // A suspended or inactive workspace is left out of the tenant context; tell it apart from a missing one.
        const unavailable = await this.tenantContextResolver.resolveUnavailableTenant(context)
        if (unavailable && isUnavailableTenant(unavailable.tenant)) {
          if (unavailable.tenant.banned || unavailable.tenant.status === 'suspended') {
            return await StaticControllerUtils.renderTenantSuspendedPage(this.staticDashboardService)
          }
          return await this.serve(context, this.staticDashboardService, false)
        }
        return await StaticControllerUtils.renderTenantMissingPage(this.staticDashboardService)
      }
    }

    return await this.serve(context, this.staticDashboardService, false)
  }
}
