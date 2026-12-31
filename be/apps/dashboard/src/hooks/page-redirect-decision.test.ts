import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import type { RedirectSession } from './page-redirect-decision'
import { decidePageRedirect, workspaceAvailability } from './page-redirect-decision'

function workspace(status: string, extra: Record<string, unknown> = {}) {
  return { id: 't1', slug: 'demo', name: 'Demo', status, isPlaceholder: status !== 'active', ...extra }
}

function session(overrides: Partial<RedirectSession> = {}): RedirectSession {
  return {
    user: { role: 'user' },
    activeWorkspace: null,
    requestedWorkspace: workspace('active'),
    requestedMembership: { id: 'm1', role: 'owner', status: 'active' },
    ...overrides,
  }
}

it('a pending workspace goes to the registration wizard', () => {
  const decision = decidePageRedirect({
    session: session({ requestedWorkspace: workspace('pending'), requestedMembership: null }),
    pathname: '/',
    currentSlug: 'demo',
  })
  assert.deepEqual(decision, { type: 'navigate', to: '/welcome' })
})

it('a suspended workspace goes to the suspended page, never the wizard', () => {
  for (const pathname of ['/', '/welcome', '/login', '/photos']) {
    const decision = decidePageRedirect({
      session: session({ requestedWorkspace: workspace('suspended') }),
      pathname,
      currentSlug: 'demo',
    })
    assert.deepEqual(decision, { type: 'navigate', to: '/tenant-suspended' }, pathname)
  }
})

it('a banned workspace counts as suspended', () => {
  assert.equal(workspaceAvailability(workspace('active', { banned: true })), 'suspended')
  const decision = decidePageRedirect({
    session: session({ requestedWorkspace: workspace('active', { banned: true, isPlaceholder: false }) }),
    pathname: '/',
    currentSlug: 'demo',
  })
  assert.deepEqual(decision, { type: 'navigate', to: '/tenant-suspended' })
})

it('an inactive workspace shows the inactive notice, never the wizard', () => {
  for (const pathname of ['/', '/welcome']) {
    const decision = decidePageRedirect({
      session: session({ requestedWorkspace: workspace('inactive') }),
      pathname,
      currentSlug: 'demo',
    })
    assert.deepEqual(decision, { type: 'navigate', to: '/tenant-inactive' }, pathname)
  }
})

it('stays on the suspended page once there', () => {
  const decision = decidePageRedirect({
    session: session({ requestedWorkspace: workspace('suspended') }),
    pathname: '/tenant-suspended',
    currentSlug: 'demo',
  })
  assert.deepEqual(decision, { type: 'stay' })
})

it('leaves the suspended page when the workspace is active again', () => {
  const decision = decidePageRedirect({ session: session(), pathname: '/tenant-suspended', currentSlug: 'demo' })
  assert.deepEqual(decision, { type: 'navigate', to: '/' })
})

it('does not hop to a suspended active workspace from another host', () => {
  const decision = decidePageRedirect({
    session: session({ requestedWorkspace: null, requestedMembership: null, activeWorkspace: workspace('suspended') }),
    pathname: '/',
    currentSlug: null,
  })
  assert.deepEqual(decision, { type: 'navigate', to: '/tenant-suspended' })
})

it('hops to the dashboard of the active workspace when the host names none', () => {
  const decision = decidePageRedirect({
    session: session({ requestedWorkspace: null, requestedMembership: null, activeWorkspace: workspace('active') }),
    pathname: '/login',
    currentSlug: null,
  })
  assert.deepEqual(decision, { type: 'hop', slug: 'demo' })
})

it('a member who cannot manage the workspace goes to no-access', () => {
  const decision = decidePageRedirect({
    session: session({ requestedMembership: { id: 'm1', role: 'member', status: 'active' } }),
    pathname: '/',
    currentSlug: 'demo',
  })
  assert.deepEqual(decision, { type: 'navigate', to: '/no-access' })
})

it('an admin of an active workspace stays where they are', () => {
  assert.deepEqual(decidePageRedirect({ session: session(), pathname: '/photos', currentSlug: 'demo' }), {
    type: 'stay',
  })
})

it('after login an admin lands on the dashboard root', () => {
  assert.deepEqual(decidePageRedirect({ session: session(), pathname: '/login', currentSlug: 'demo' }), {
    type: 'navigate',
    to: '/',
  })
})

it('a superadmin goes to the superadmin pages', () => {
  const decision = decidePageRedirect({
    session: session({ user: { role: 'superadmin' } }),
    pathname: '/login',
    currentSlug: 'root',
  })
  assert.deepEqual(decision, { type: 'navigate', to: '/superadmin/settings' })
})

it('a signed-out visitor on a private page goes to login', () => {
  assert.deepEqual(decidePageRedirect({ session: null, pathname: '/photos', currentSlug: 'demo' }), {
    type: 'navigate',
    to: '/login',
  })
})
