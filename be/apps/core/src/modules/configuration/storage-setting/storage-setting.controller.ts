import { BizException, ErrorCode } from '@core/errors'
import { TenantRoles } from '@core/guards/roles.decorator'
import { BypassResponseTransform } from '@core/interceptors/response-transform.decorator'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { Body, Controller, createZodSchemaDto, Delete, Get, Param, Post } from '@tsuki-hono/common'
import { z } from 'zod'

import type { GetSettingsBodyDto } from '../setting/setting.dto'
import { DeleteSettingDto, GetSettingDto, SetSettingDto } from '../setting/setting.dto'
import type { SettingEntryInput } from '../setting/setting.service'
import { StorageConnectionTester } from './storage-connection-tester.service'
import { StorageSettingService } from './storage-setting.service'

const STORAGE_SETTING_KEYS = ['builder.storage.providers', 'builder.storage.activeProvider'] as const
type StorageSettingKey = (typeof STORAGE_SETTING_KEYS)[number]

class TestConnectionDto extends createZodSchemaDto(z.object({ providerId: z.string().trim().min(1).max(100) })) {}

@Controller('storage/settings')
@TenantRoles('admin')
export class StorageSettingController {
  constructor(
    private readonly storageSettingService: StorageSettingService,
    private readonly connectionTester: StorageConnectionTester,
  ) {}

  @Get('/ui-schema')
  @BypassResponseTransform()
  async getUiSchema() {
    return await this.storageSettingService.getUiSchema()
  }

  @Get('/:key')
  @BypassResponseTransform()
  async get(@Param() { key }: GetSettingDto) {
    this.ensureKeyAllowed(key)
    const value = await this.storageSettingService.get(key as StorageSettingKey)
    return { key, value }
  }

  @Get('/')
  @BypassResponseTransform()
  async getAll() {
    const values = await this.storageSettingService.getMany(STORAGE_SETTING_KEYS)

    return { values }
  }

  /** Reads a random key through a saved provider; the outcome (connected or the storage error) is in the body. */
  @Post('/test')
  async testConnection(@Body() { providerId }: TestConnectionDto) {
    const tenant = requireTenantContext()
    return await this.connectionTester.checkSavedProvider(tenant.tenant.id, providerId)
  }

  @Post('/batch')
  @BypassResponseTransform()
  async getMany(@Body() { keys }: GetSettingsBodyDto) {
    if (!keys) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: 'settings keys is required',
      })
    }
    keys.forEach(this.ensureKeyAllowed)
    const typedKeys = keys as StorageSettingKey[]
    const values = await this.storageSettingService.getMany(typedKeys)
    return { values }
  }

  @Post('/')
  async set(@Body() { entries }: SetSettingDto) {
    entries.forEach(entry => this.ensureKeyAllowed(entry.key))
    await this.storageSettingService.setMany(entries as readonly SettingEntryInput[])
    return { updated: entries }
  }

  @Delete('/:key')
  async delete(@Param() { key }: GetSettingDto) {
    this.ensureKeyAllowed(key)
    await this.storageSettingService.delete(key as StorageSettingKey)
    return { key, deleted: true }
  }

  @Delete('/')
  async deleteMany(@Body() { keys }: DeleteSettingDto) {
    keys.forEach(this.ensureKeyAllowed)
    const typedKeys = keys as StorageSettingKey[]
    await this.storageSettingService.deleteMany(typedKeys)
    return { keys, deleted: true }
  }

  private ensureKeyAllowed(key: string) {
    if (!STORAGE_SETTING_KEYS.includes(key as StorageSettingKey)) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: 'Only storage settings are available' })
    }
  }
}
