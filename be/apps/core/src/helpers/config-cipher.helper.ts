import { Buffer } from 'node:buffer'
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const AES_ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16

export interface ConfigCipher {
  encrypt: (value: string) => string
  decrypt: (payload: string) => string
}

/**
 * AES-256-GCM keyed by sha256(secret). Payloads are base64 of iv | auth tag | ciphertext,
 * the layout tenant settings have always been stored in.
 */
export function createConfigCipher(secret: string): ConfigCipher {
  const key = createHash('sha256').update(secret).digest()

  return {
    encrypt(value) {
      const iv = randomBytes(IV_LENGTH)
      const cipher = createCipheriv(AES_ALGORITHM, key, iv)
      const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
      return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64')
    },
    decrypt(payload) {
      const buffer = Buffer.from(payload, 'base64')
      const iv = buffer.subarray(0, IV_LENGTH)
      const authTag = buffer.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH)
      const encrypted = buffer.subarray(IV_LENGTH + AUTH_TAG_LENGTH)
      const decipher = createDecipheriv(AES_ALGORITHM, key, iv)
      decipher.setAuthTag(authTag)
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
    },
  }
}

/** A sensitive system setting is stored as the encrypted JSON of its value, so any JSON value survives. */
export function sealSettingValue(value: unknown, isSensitive: boolean, cipher: ConfigCipher): unknown {
  if (!isSensitive || value === null || value === undefined) {
    return value ?? null
  }
  return cipher.encrypt(JSON.stringify(value))
}

export function openSettingValue(record: { value: unknown, isSensitive: boolean }, cipher: ConfigCipher): unknown {
  if (!record.isSensitive || typeof record.value !== 'string') {
    return record.value ?? null
  }
  return JSON.parse(cipher.decrypt(record.value))
}
