import 'reflect-metadata'

import type { Context } from 'hono'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { StaticControllerUtils } from './static-controller.utils'
import { StaticDashboardController } from './static-dashboard.controller'

function createController(unavailable: { tenant: { status: string, banned: boolean } } | null) {
  const staticWebService = { handleRequest: vi.fn(async () => null) }
  const staticDashboardService = {
    handleRequest: vi.fn(async () => new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })),
  }
  const resolver = { resolveUnavailableTenant: vi.fn(async () => unavailable) }
  const controller = new StaticDashboardController(
    staticWebService as never,
    staticDashboardService as never,
    resolver as never,
  )
  return { controller }
}

const context = { req: { path: '/platform/', header: () => undefined } } as unknown as Context

describe('static dashboard on an unusable workspace host', () => {
  beforeEach(() => {
    vi.spyOn(StaticControllerUtils, 'isReservedTenant').mockReturnValue(false)
    vi.spyOn(StaticControllerUtils, 'shouldRenderTenantMissingPage').mockReturnValue(true)
  })
  afterEach(() => vi.restoreAllMocks())

  it('renders the suspended page for a suspended workspace', async () => {
    const suspended = vi
      .spyOn(StaticControllerUtils, 'renderTenantSuspendedPage')
      .mockResolvedValue(new Response('suspended', { status: 403 }))
    const { controller } = createController({ tenant: { status: 'suspended', banned: false } })
    const response = await controller.getStaticDashboardIndexWithBasename(context)
    expect(suspended).toHaveBeenCalled()
    expect(response.status).toBe(403)
  })

  it('renders the suspended page for a banned workspace', async () => {
    const suspended = vi
      .spyOn(StaticControllerUtils, 'renderTenantSuspendedPage')
      .mockResolvedValue(new Response('suspended', { status: 403 }))
    const { controller } = createController({ tenant: { status: 'active', banned: true } })
    await controller.getStaticDashboardIndexWithBasename(context)
    expect(suspended).toHaveBeenCalled()
  })

  it('serves the dashboard for an inactive workspace so it can show its notice', async () => {
    const missing = vi.spyOn(StaticControllerUtils, 'renderTenantMissingPage')
    const { controller } = createController({ tenant: { status: 'inactive', banned: false } })
    const serve = vi
      .spyOn(controller as unknown as { serve: () => Promise<Response> }, 'serve')
      .mockResolvedValue(new Response('spa'))
    await controller.getStaticDashboardIndexWithBasename(context)
    expect(missing).not.toHaveBeenCalled()
    expect(serve).toHaveBeenCalled()
  })

  it('still renders the missing page when no workspace exists', async () => {
    const missing = vi
      .spyOn(StaticControllerUtils, 'renderTenantMissingPage')
      .mockResolvedValue(new Response('missing', { status: 404 }))
    const { controller } = createController(null)
    const response = await controller.getStaticDashboardIndexWithBasename(context)
    expect(missing).toHaveBeenCalled()
    expect(response.status).toBe(404)
  })
})
