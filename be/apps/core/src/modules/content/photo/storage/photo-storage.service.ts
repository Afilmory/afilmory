import type { BuilderConfig, StorageConfig } from '@afilmory/builder'
import { LOCAL_STORAGE_PROVIDERS } from '@afilmory/builder/storage/index.js'
import type {
  B2Config,
  GitHubConfig,
  LocalStorageProviderName,
  ManagedStorageConfig,
  RemoteStorageConfig,
  S3CompatibleConfig,
} from '@afilmory/builder/storage/interfaces.js'
import { DATABASE_ONLY_PROVIDER } from '@afilmory/db'
import { BizException, ErrorCode } from '@core/errors'
import {
  normalizeStringToUndefined,
  parseBoolean,
  parseNumber,
  requireStringWithMessage,
} from '@core/helpers/normalize.helper'
import { BuilderConfigService } from '@core/modules/configuration/builder-config/builder-config.service'
import { SettingService } from '@core/modules/configuration/setting/setting.service'
import type { BuilderStorageProvider } from '@core/modules/configuration/setting/storage-provider.utils'
import { SystemSettingService } from '@core/modules/configuration/system-setting/system-setting.service'
import { StoragePlanService } from '@core/modules/platform/billing/plan/storage-plan.service'
import { injectable } from 'tsyringe'

import { parseRetryMode } from './storage-config-parser.utils'

type ResolveOverrides = {
  builderConfig?: BuilderConfig
  storageConfig?: StorageConfig
}

const MANAGED_ACTIVE_PROVIDER_ID = 'managed'

/** A concrete storage: the one a record lives in, independent of the tenant's current setting. */
export interface StorageTarget {
  /** What `photo_asset.storage_provider` holds: `managed`, or the provider type of the tenant's own storage. */
  storageProvider: string
  /** The managed provider id, or the id of the tenant's own provider; stable across setting changes. */
  providerKey: string
  storageConfig: StorageConfig
}

@injectable()
export class PhotoStorageService {
  constructor(
    private readonly settingService: SettingService,
    private readonly builderConfigService: BuilderConfigService,
    private readonly systemSettingService: SystemSettingService,
    private readonly storagePlanService: StoragePlanService,
  ) {}

  async resolveConfigForTenant(
    tenantId: string,
    overrides: ResolveOverrides = {},
  ): Promise<{ builderConfig: BuilderConfig, storageConfig: StorageConfig }> {
    if (overrides.builderConfig) {
      const storageConfig = overrides.storageConfig ?? overrides.builderConfig.user?.storage
      if (!storageConfig) {
        throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
          message: 'Builder config override is missing storage configuration.',
        })
      }
      return { builderConfig: overrides.builderConfig, storageConfig }
    }

    if (await this.isManagedStorageActiveForTenant(tenantId)) {
      const managedConfig = await this.resolveManagedStorageConfig(tenantId)
      const builderConfig = await this.builderConfigService.getConfigForTenant(tenantId)
      const userSettings = this.ensureUserSettings(builderConfig)
      userSettings.storage = managedConfig
      return { builderConfig, storageConfig: managedConfig }
    }

    const activeProvider = await this.settingService.getActiveStorageProvider({ tenantId })
    if (!activeProvider) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: 'Active storage provider is not configured. Configure storage settings before running sync.',
      })
    }

    const storageConfig = this.mapProviderToStorageConfig(activeProvider)
    const builderConfig = await this.builderConfigService.getConfigForTenant(tenantId)
    const userSettings = this.ensureUserSettings(builderConfig)
    userSettings.storage = storageConfig

    return { builderConfig, storageConfig }
  }

  /**
   * Whether photos go to managed storage: managed is the active provider and the workspace holds an
   * active storage plan. This is the branch `resolveConfigForTenant()` takes, without resolving BYO
   * credentials, so callers that only need the mode never fail on an incomplete BYO setup.
   */
  async isManagedStorageActiveForTenant(tenantId: string): Promise<boolean> {
    const activeProviderId = await this.settingService.get('builder.storage.activeProvider', { tenantId })
    if (typeof activeProviderId !== 'string' || activeProviderId.trim() !== MANAGED_ACTIVE_PROVIDER_ID) {
      return false
    }
    return (await this.storagePlanService.getActivePlanSummaryForTenant(tenantId)) !== null
  }

  /**
   * The storage a record lives in. A `managed` record is always handled by managed storage, whatever
   * the tenant uses now or whether its plan is active; a record on the tenant's own storage by the
   * tenant's provider of that type. Deletes and moves resolve through this, never through the
   * tenant's current setting, so they cannot reach the wrong bucket after a switch.
   */
  async resolveRecordStorageTarget(tenantId: string, storageProvider: string): Promise<StorageTarget> {
    if (storageProvider === MANAGED_ACTIVE_PROVIDER_ID) {
      const provider = await this.requireManagedProvider()
      return {
        storageProvider: MANAGED_ACTIVE_PROVIDER_ID,
        providerKey: provider.id,
        storageConfig: this.buildManagedStorageConfig(tenantId, provider),
      }
    }

    if (storageProvider === DATABASE_ONLY_PROVIDER) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '数据库占位资源没有对应的存储。' })
    }

    const providers = await this.settingService.getStorageProvidersRaw({ tenantId })
    const candidates = providers.filter(provider => provider.type === storageProvider)
    const activeId = await this.settingService.get('builder.storage.activeProvider', { tenantId })
    const provider
      = candidates.find(candidate => candidate.id === activeId) ?? (candidates.length === 1 ? candidates[0] : null)
    if (!provider) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: `找不到照片所在的存储（${storageProvider}），请检查存储设置。`,
      })
    }

    return { storageProvider, providerKey: provider.id, storageConfig: this.mapProviderToStorageConfig(provider) }
  }

  /** The storage new photos go to now, as a target that stays valid if the setting changes later. */
  async resolveCurrentStorageTarget(tenantId: string): Promise<StorageTarget> {
    if (await this.isManagedStorageActiveForTenant(tenantId)) {
      return await this.resolveRecordStorageTarget(tenantId, MANAGED_ACTIVE_PROVIDER_ID)
    }
    const provider = await this.settingService.getActiveStorageProvider({ tenantId })
    if (!provider) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: 'Active storage provider is not configured. Configure storage settings before running sync.',
      })
    }
    return {
      storageProvider: provider.type,
      providerKey: provider.id,
      storageConfig: this.mapProviderToStorageConfig(provider),
    }
  }

  /** The storage a deletion entry names; null once that provider is no longer configured. */
  async resolveStorageConfigByProviderKey(
    tenantId: string,
    storageProvider: string,
    providerKey: string,
  ): Promise<StorageConfig | null> {
    if (storageProvider === MANAGED_ACTIVE_PROVIDER_ID) {
      const provider = await this.systemSettingService.getManagedStorageProviderById(providerKey)
      return provider ? this.buildManagedStorageConfig(tenantId, provider) : null
    }
    const providers = await this.settingService.getStorageProvidersRaw({ tenantId })
    const provider = providers.find(candidate => candidate.id === providerKey && candidate.type === storageProvider)
    return provider ? this.mapProviderToStorageConfig(provider) : null
  }

  private async resolveManagedStorageConfig(tenantId: string): Promise<ManagedStorageConfig> {
    return this.buildManagedStorageConfig(tenantId, await this.requireManagedProvider())
  }

  private async requireManagedProvider(): Promise<BuilderStorageProvider> {
    const provider = await this.systemSettingService.getManagedStorageProvider()
    if (!provider) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: '托管存储尚未启用或未配置 Provider。',
      })
    }
    return provider
  }

  private buildManagedStorageConfig(tenantId: string, provider: BuilderStorageProvider): ManagedStorageConfig {
    return {
      provider: 'managed',
      providerKey: provider.id,
      tenantId,
      upstream: this.mapProviderToStorageConfig(provider) as RemoteStorageConfig,
      basePrefix: null,
    }
  }

  mapProviderToStorageConfig(provider: BuilderStorageProvider): StorageConfig {
    this.assertProviderSupported(provider.type)

    const config = provider.config ?? {}
    switch (provider.type) {
      case 's3':
      case 'oss':
      case 'cos': {
        const providerLabel = provider.type.toUpperCase()
        const bucket = requireStringWithMessage(
          config.bucket,
          `Active ${providerLabel} storage provider is missing \`bucket\`.`,
        )
        const result: S3CompatibleConfig = {
          provider: provider.type as S3CompatibleConfig['provider'],
          bucket,
        }

        const region = normalizeStringToUndefined(config.region)
        if (region)
          result.region = region
        const endpoint = normalizeStringToUndefined(config.endpoint)
        if (endpoint)
          result.endpoint = endpoint
        const accessKeyId = normalizeStringToUndefined(config.accessKeyId)
        if (accessKeyId)
          result.accessKeyId = accessKeyId
        const secretAccessKey = normalizeStringToUndefined(config.secretAccessKey)
        if (secretAccessKey)
          result.secretAccessKey = secretAccessKey

        const prefix = normalizeStringToUndefined(config.prefix)
        if (prefix)
          result.prefix = prefix
        const customDomain = normalizeStringToUndefined(config.customDomain)
        if (customDomain)
          result.customDomain = customDomain
        const excludeRegex = normalizeStringToUndefined(config.excludeRegex)
        if (excludeRegex)
          result.excludeRegex = excludeRegex

        const maxFileLimit = parseNumber(config.maxFileLimit)
        if (typeof maxFileLimit === 'number')
          result.maxFileLimit = maxFileLimit
        const keepAlive = parseBoolean(config.keepAlive)
        if (typeof keepAlive === 'boolean')
          result.keepAlive = keepAlive
        const maxSockets = parseNumber(config.maxSockets)
        if (typeof maxSockets === 'number')
          result.maxSockets = maxSockets
        const connectionTimeoutMs = parseNumber(config.connectionTimeoutMs)
        if (typeof connectionTimeoutMs === 'number')
          result.connectionTimeoutMs = connectionTimeoutMs
        const socketTimeoutMs = parseNumber(config.socketTimeoutMs)
        if (typeof socketTimeoutMs === 'number')
          result.socketTimeoutMs = socketTimeoutMs
        const requestTimeoutMs = parseNumber(config.requestTimeoutMs)
        if (typeof requestTimeoutMs === 'number')
          result.requestTimeoutMs = requestTimeoutMs
        const idleTimeoutMs = parseNumber(config.idleTimeoutMs)
        if (typeof idleTimeoutMs === 'number')
          result.idleTimeoutMs = idleTimeoutMs
        const totalTimeoutMs = parseNumber(config.totalTimeoutMs)
        if (typeof totalTimeoutMs === 'number')
          result.totalTimeoutMs = totalTimeoutMs
        const retryMode = parseRetryMode(config.retryMode)
        if (retryMode)
          result.retryMode = retryMode
        const maxAttempts = parseNumber(config.maxAttempts)
        if (typeof maxAttempts === 'number')
          result.maxAttempts = maxAttempts
        const downloadConcurrency = parseNumber(config.downloadConcurrency)
        if (typeof downloadConcurrency === 'number')
          result.downloadConcurrency = downloadConcurrency
        const sigV4Service = normalizeStringToUndefined(config.sigV4Service)
        if (sigV4Service)
          result.sigV4Service = sigV4Service

        return result
      }
      case 'github': {
        const owner = requireStringWithMessage(config.owner, 'Active GitHub storage provider is missing `owner`.')
        const repo = requireStringWithMessage(config.repo, 'Active GitHub storage provider is missing `repo`.')

        const result: GitHubConfig = {
          provider: 'github',
          owner,
          repo,
        }

        const branch = normalizeStringToUndefined(config.branch)
        if (branch)
          result.branch = branch
        const token = normalizeStringToUndefined(config.token)
        if (token)
          result.token = token
        const pathValue = normalizeStringToUndefined(config.path)
        if (pathValue)
          result.path = pathValue
        const useRawUrl = parseBoolean(config.useRawUrl)
        if (typeof useRawUrl === 'boolean')
          result.useRawUrl = useRawUrl
        const customDomain = normalizeStringToUndefined(config.customDomain)
        if (customDomain)
          result.customDomain = customDomain

        return result
      }
      case 'b2': {
        const applicationKeyId = requireStringWithMessage(
          config.applicationKeyId,
          'Active B2 storage provider is missing `applicationKeyId`.',
        )
        const applicationKey = requireStringWithMessage(
          config.applicationKey,
          'Active B2 storage provider is missing `applicationKey`.',
        )
        const bucketId = requireStringWithMessage(config.bucketId, 'Active B2 storage provider is missing `bucketId`.')

        const bucketName = requireStringWithMessage(
          config.bucketName,
          'Active B2 storage provider is missing `bucketName`.',
        )

        const result: B2Config = {
          provider: 'b2',
          applicationKeyId,
          applicationKey,
          bucketId,
          bucketName,
        }
        const prefix = normalizeStringToUndefined(config.prefix)
        if (prefix)
          result.prefix = prefix
        const customDomain = normalizeStringToUndefined(config.customDomain)
        if (customDomain)
          result.customDomain = customDomain
        const excludeRegex = normalizeStringToUndefined(config.excludeRegex)
        if (excludeRegex)
          result.excludeRegex = excludeRegex

        const maxFileLimit = parseNumber(config.maxFileLimit)
        if (typeof maxFileLimit === 'number')
          result.maxFileLimit = maxFileLimit
        const authorizationTtlMs = parseNumber(config.authorizationTtlMs)
        if (typeof authorizationTtlMs === 'number')
          result.authorizationTtlMs = authorizationTtlMs
        const uploadUrlTtlMs = parseNumber(config.uploadUrlTtlMs)
        if (typeof uploadUrlTtlMs === 'number')
          result.uploadUrlTtlMs = uploadUrlTtlMs

        return result
      }
      default: {
        throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
          message: `Unsupported storage provider type: ${provider.type}`,
        })
      }
    }
  }

  private assertProviderSupported(provider: string): void {
    if (LOCAL_STORAGE_PROVIDERS.includes(provider as LocalStorageProviderName)) {
      const label = provider === 'eagle' ? 'Eagle' : provider === 'local' ? 'Local' : provider
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: `云端服务不支持 ${label} 存储提供商`,
      })
    }
  }

  private ensureUserSettings(config: BuilderConfig): NonNullable<BuilderConfig['user']> {
    if (!config.user) {
      config.user = {
        storage: null,
      }
    }
    return config.user
  }
}
