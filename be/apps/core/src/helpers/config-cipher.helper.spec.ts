import { Buffer } from 'node:buffer'
import { createCipheriv, createHash, randomBytes } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { createConfigCipher, openSettingValue, sealSettingValue } from './config-cipher.helper'

const SECRET = 'test-config-encryption-key'

describe('config cipher', () => {
  it('round-trips a value without leaving it readable', () => {
    const cipher = createConfigCipher(SECRET)
    const payload = cipher.encrypt('K004-secret')

    expect(payload).not.toContain('K004-secret')
    expect(cipher.decrypt(payload)).toBe('K004-secret')
  })

  it('reads payloads in the layout tenant settings already store: iv, auth tag, ciphertext', () => {
    const key = createHash('sha256').update(SECRET).digest()
    const iv = randomBytes(12)
    const encryptor = createCipheriv('aes-256-gcm', key, iv)
    const encrypted = Buffer.concat([encryptor.update('legacy', 'utf8'), encryptor.final()])
    const payload = Buffer.concat([iv, encryptor.getAuthTag(), encrypted]).toString('base64')

    expect(createConfigCipher(SECRET).decrypt(payload)).toBe('legacy')
  })

  it('refuses a payload sealed with another key', () => {
    const payload = createConfigCipher('other-key').encrypt('secret')

    expect(() => createConfigCipher(SECRET).decrypt(payload)).toThrow()
  })
})

describe('system setting values', () => {
  const cipher = createConfigCipher(SECRET)
  const providers = JSON.stringify([{ id: 'b2', config: { applicationKey: 'K004-secret' } }])

  it('stores a sensitive value encrypted and reads it back unchanged', () => {
    const stored = sealSettingValue(providers, true, cipher)

    expect(typeof stored).toBe('string')
    expect(String(stored)).not.toContain('K004-secret')
    expect(openSettingValue({ value: stored, isSensitive: true }, cipher)).toBe(providers)
  })

  it('keeps non-string sensitive values intact', () => {
    const value = { clientSecret: 'abc', scopes: ['a'] }
    const stored = sealSettingValue(value, true, cipher)

    expect(openSettingValue({ value: stored, isSensitive: true }, cipher)).toEqual(value)
  })

  it('leaves plain values and null alone', () => {
    expect(sealSettingValue({ a: 1 }, false, cipher)).toEqual({ a: 1 })
    expect(sealSettingValue(null, true, cipher)).toBeNull()
    expect(openSettingValue({ value: providers, isSensitive: false }, cipher)).toBe(providers)
    expect(openSettingValue({ value: null, isSensitive: true }, cipher)).toBeNull()
  })
})
