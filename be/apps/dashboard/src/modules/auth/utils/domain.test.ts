import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { buildRootTenantUrl, buildTenantDashboardUrl, DASHBOARD_BASENAME } from './domain'

const productionHost = { protocol: 'https:', hostname: 'old.afilmory.art', port: '' }
const localHost = { protocol: 'http:', hostname: 'old.localhost', port: '5173' }

it('buildTenantDashboardUrl lands on the dashboard root of the target workspace, not its gallery', () => {
  assert.equal(buildTenantDashboardUrl('demo', '/', productionHost), 'https://demo.afilmory.art/platform/')
})

it('buildTenantDashboardUrl keeps the dashboard path under /platform', () => {
  assert.equal(buildTenantDashboardUrl('demo', '/login', productionHost), 'https://demo.afilmory.art/platform/login')
  assert.equal(buildTenantDashboardUrl('demo', 'photos', productionHost), 'https://demo.afilmory.art/platform/photos')
})

it('buildTenantDashboardUrl keeps the dev port on localhost workspaces', () => {
  assert.equal(buildTenantDashboardUrl('Demo', '/', localHost), 'http://demo.localhost:5173/platform/')
})

it('buildRootTenantUrl sends the root hop to the root portal inside the dashboard', () => {
  assert.equal(buildRootTenantUrl('/root-login', productionHost), 'https://root.afilmory.art/platform/root-login')
})

it('the dashboard basename matches the path core serves the dashboard from', () => {
  assert.equal(DASHBOARD_BASENAME, '/platform')
})
