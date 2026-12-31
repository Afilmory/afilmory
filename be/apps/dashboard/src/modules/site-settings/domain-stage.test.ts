import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- Runs with `tsx --test`, not vitest.
import { it } from 'node:test'

import { canCheckDomain, resolveDomainStage } from './domain-stage'

it('a verified domain is active', () => {
  assert.equal(resolveDomainStage({ status: 'verified', hostnameStatus: 'active', sslStatus: 'active' }), 'active')
})

it('a pending domain waits for DNS until Cloudflare sees the hostname', () => {
  assert.equal(
    resolveDomainStage({ status: 'pending', hostnameStatus: 'pending', sslStatus: 'pending_validation' }),
    'waiting-dns',
  )
  assert.equal(resolveDomainStage({ status: 'pending', hostnameStatus: null, sslStatus: null }), 'waiting-dns')
})

it('a pending domain whose hostname is active is issuing its certificate', () => {
  assert.equal(
    resolveDomainStage({ status: 'pending', hostnameStatus: 'active', sslStatus: 'pending_validation' }),
    'issuing-certificate',
  )
})

it('a disabled domain is disabled', () => {
  assert.equal(resolveDomainStage({ status: 'disabled', hostnameStatus: 'moved', sslStatus: 'deleted' }), 'disabled')
})

it('pending and disabled domains can be checked again; an active one cannot', () => {
  assert.equal(canCheckDomain('waiting-dns'), true)
  assert.equal(canCheckDomain('issuing-certificate'), true)
  assert.equal(canCheckDomain('disabled'), true)
  assert.equal(canCheckDomain('active'), false)
})
