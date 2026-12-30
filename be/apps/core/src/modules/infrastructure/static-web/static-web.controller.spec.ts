import 'reflect-metadata'

import type { Context } from 'hono'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { StaticControllerUtils } from './static-controller.utils'
import { StaticWebController } from './static-web.controller'

const DEV_HOST = 'http://localhost:5173'
const BUILT_INDEX = '<!doctype html><html><head><title>Built index</title></head><body></body></html>'

function createController() {
  const staticWebService = {
    handleRequest: vi.fn(async () => new Response(BUILT_INDEX, { headers: { 'Content-Type': 'text/html' } })),
    transformIndexHtml: vi.fn(async (html: string) => html),
    decorateHomepageResponse: vi.fn(async (_context: Context, response: Response) => response),
  }
  const staticDashboardService = { handleRequest: vi.fn(async () => null) }
  const controller = new StaticWebController(staticWebService as never, staticDashboardService as never)
  return { controller, staticWebService }
}

async function requestIndex(dev?: string) {
  const { controller } = createController()
  const context = { req: { path: '/' } } as Context
  const response = await controller.getStaticWebIndex(context, { dev } as never)
  return await response.text()
}

describe('static web index dev query', () => {
  beforeEach(() => {
    vi.spyOn(StaticControllerUtils, 'ensureTenantAvailable').mockResolvedValue(null)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('ignores the dev query outside development', async () => {
    vi.stubEnv('NODE_ENV', 'production')

    const html = await requestIndex(DEV_HOST)

    expect(html).toBe(BUILT_INDEX)
    expect(html).not.toContain(DEV_HOST)
  })

  it('serves the dev template for the dev query in development', async () => {
    vi.stubEnv('NODE_ENV', 'development')

    const html = await requestIndex(DEV_HOST)

    expect(html).toContain(`src="${DEV_HOST}/@vite/client"`)
    expect(html).not.toContain('{{host}}')
  })
})
