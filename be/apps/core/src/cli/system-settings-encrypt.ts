import { createLogger } from '@tsuki-hono/common'

import { APP_GLOBAL_PREFIX } from '../app.constants'
import { createConfiguredApp } from '../app.factory'
import { PgPoolProvider } from '../database/database.provider'
import { SYSTEM_SETTING_DEFINITIONS } from '../modules/configuration/system-setting/system-setting.constants'
import { SystemSettingStore } from '../modules/configuration/system-setting/system-setting.store.service'
import { RedisProvider } from '../redis/redis.provider'

const logger = createLogger('CLI:SystemSettingsEncrypt')
const COMMAND_NAME = 'system-settings:encrypt'

export interface SystemSettingsEncryptCliOptions {
  readonly command: typeof COMMAND_NAME
}

export function parseSystemSettingsEncryptCliArgs(argv: readonly string[]): SystemSettingsEncryptCliOptions | null {
  return argv[0] === COMMAND_NAME ? { command: COMMAND_NAME } : null
}

/** Encrypts every sensitive system setting that is still stored in plain text. Safe to rerun. */
export async function handleSystemSettingsEncryptCli(_options: SystemSettingsEncryptCliOptions): Promise<void> {
  const app = await createConfiguredApp({ globalPrefix: APP_GLOBAL_PREFIX })
  const container = app.getContainer()
  const poolProvider = container.resolve(PgPoolProvider)
  const redisProvider = container.resolve(RedisProvider)

  try {
    const sensitiveKeys = Object.values(SYSTEM_SETTING_DEFINITIONS)
      .filter(definition => 'isSensitive' in definition && definition.isSensitive)
      .map(definition => definition.key)
    const sealed = await container.resolve(SystemSettingStore).sealPlaintext(sensitiveKeys)
    logger.info(
      sealed.length > 0
        ? `Encrypted ${sealed.length} system settings: ${sealed.join(', ')}`
        : `All ${sensitiveKeys.length} sensitive system settings are already encrypted or unset.`,
    )
  }
  finally {
    await app.close(COMMAND_NAME)
    try {
      await poolProvider.getPool().end()
    }
    catch (error) {
      logger.warn(`Failed to close PostgreSQL pool cleanly: ${String(error)}`)
    }
    try {
      redisProvider.getClient().disconnect()
    }
    catch (error) {
      logger.warn(`Failed to disconnect Redis client cleanly: ${String(error)}`)
    }
  }
}
