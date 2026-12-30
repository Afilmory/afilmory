import type { Buffer } from 'node:buffer'

import { logger } from '../logger/index.js'
import { StorageFactory } from './factory.js'
import type {
  StorageConfig,
  StorageObject,
  StorageProvider,
  StorageUploadOptions,
  StorageUploadProgress,
  StorageUploadProgressHandler,
} from './interfaces.js'

/** The builder writes thumbnails and OG cards under this directory; it never holds source photos. */
const RESERVED_DIRECTORY = '.afilmory'

function isReservedKey(key: string): boolean {
  return key.replaceAll('\\', '/').split('/').includes(RESERVED_DIRECTORY)
}

export class StorageManager {
  protected provider: StorageProvider
  protected currentConfig: StorageConfig
  private readonly excludeFilters: Array<(key: string) => boolean> = []
  private uploadObserver?: StorageUploadProgressHandler

  constructor(config: StorageConfig) {
    this.provider = StorageFactory.createProvider(config)
    this.currentConfig = config
  }

  setUploadObserver(observer?: StorageUploadProgressHandler): void {
    this.uploadObserver = observer
  }

  clearUploadObserver(): void {
    this.uploadObserver = undefined
  }

  private createProgressPipeline(
    localHandler?: StorageUploadProgressHandler,
  ): StorageUploadProgressHandler | undefined {
    if (!localHandler && !this.uploadObserver) {
      return undefined
    }

    return async (event: StorageUploadProgress) => {
      const provider = event.provider ?? this.currentConfig?.provider
      const enriched: StorageUploadProgress = provider ? { ...event, provider } : event
      if (localHandler) {
        await localHandler(enriched)
      }
      if (this.uploadObserver) {
        await this.uploadObserver(enriched)
      }
    }
  }

  private applyExcludes<T extends StorageObject>(objects: T[]): T[] {
    return objects.filter((obj) => {
      const { key } = obj
      if (!key) {
        return true
      }
      return !isReservedKey(key) && !this.excludeFilters.some(filter => filter(key))
    })
  }

  /**
   * 从存储中获取文件
   * @param key 文件的键值/路径
   * @param logger 可选的日志记录器
   * @returns 文件的 Buffer 数据，如果不存在则返回 null
   */
  async getFile(key: string): Promise<Buffer | null> {
    return this.provider.getFile(key)
  }

  /**
   * 列出存储中的所有图片文件
   * @returns 图片文件对象数组
   */
  async listImages(): Promise<StorageObject[]> {
    const objects = await this.provider.listImages()
    return this.applyExcludes(objects)
  }

  /**
   * 列出存储中的所有文件
   * @returns 所有文件对象数组
   */
  async listAllFiles(): Promise<StorageObject[]> {
    const objects = await this.provider.listAllFiles()
    return this.applyExcludes(objects)
  }

  /**
   * 生成文件的公共访问 URL
   * @param key 文件的键值/路径
   * @returns 公共访问 URL
   */
  async generatePublicUrl(key: string): Promise<string> {
    return this.provider.generatePublicUrl(key)
  }

  /**
   * 检测 Live Photos 配对
   * @param allObjects 所有文件对象（可选，如果不提供则自动获取）
   * @returns Live Photo 配对映射 (图片 key -> 视频对象)
   */
  async detectLivePhotos(allObjects?: StorageObject[]): Promise<Map<string, StorageObject>> {
    const sourceObjects = allObjects ?? (await this.provider.listAllFiles())
    const filtered = this.applyExcludes(sourceObjects)
    return this.provider.detectLivePhotos(filtered)
  }

  /**
   * Whether an object exists, checked directly. Providers without a direct check fall back to
   * downloading it, which can read an outage as "missing"; the remote providers all implement it.
   */
  async exists(key: string): Promise<boolean> {
    if (typeof this.provider.exists === 'function') {
      return await this.provider.exists(key)
    }
    return (await this.provider.getFile(key)) !== null
  }

  async deleteFile(key: string): Promise<void> {
    await this.provider.deleteFile(key)
  }

  /** Copies an object, server-side where the provider can, by download and upload otherwise. */
  async copyFile(sourceKey: string, targetKey: string, options?: StorageUploadOptions): Promise<StorageObject> {
    if (typeof this.provider.copyFile === 'function') {
      return await this.provider.copyFile(sourceKey, targetKey, options)
    }
    const data = await this.provider.getFile(sourceKey)
    if (!data) {
      throw new Error(`copyFile failed: source ${sourceKey} does not exist`)
    }
    return await this.provider.uploadFile(targetKey, data, options)
  }

  async deleteFolder(prefix: string): Promise<void> {
    await this.provider.deleteFolder(prefix)
  }

  async uploadFile(key: string, data: Buffer, options?: StorageUploadOptions): Promise<StorageObject> {
    const bytes = data?.byteLength ?? 0
    const progressHandler = this.createProgressPipeline(options?.onProgress)
    const providerOptions = progressHandler ? { ...options, onProgress: progressHandler } : options

    if (progressHandler) {
      await progressHandler({
        key,
        status: 'start',
        size: bytes || undefined,
        bytesUploaded: bytes || undefined,
        totalBytes: bytes || undefined,
      })
    }
    const startedAt = Date.now()

    try {
      const uploaded = await this.provider.uploadFile(key, data, providerOptions)
      const elapsedMs = Date.now() - startedAt
      const resolvedSize = uploaded.size ?? (bytes || undefined)
      if (progressHandler) {
        await progressHandler({
          key,
          status: 'complete',
          size: resolvedSize,
          elapsedMs,
        })
      }
      return uploaded
    }
    catch (error) {
      if (progressHandler) {
        await progressHandler({
          key,
          status: 'error',
          error,
        })
      }
      throw error
    }
  }

  async moveFile(sourceKey: string, targetKey: string, options?: StorageUploadOptions): Promise<StorageObject> {
    if (!sourceKey || !targetKey) {
      throw new Error('moveFile requires both sourceKey and targetKey')
    }

    if (sourceKey === targetKey) {
      const buffer = await this.provider.getFile(sourceKey)
      if (!buffer) {
        throw new Error(`moveFile failed: source ${sourceKey} does not exist`)
      }
      return {
        key: targetKey,
        size: buffer.length,
        lastModified: new Date(),
      }
    }

    if (typeof this.provider.moveFile === 'function') {
      return await this.provider.moveFile(sourceKey, targetKey, options)
    }

    // Fallback: download, upload, delete
    const fileBuffer = await this.provider.getFile(sourceKey)
    if (!fileBuffer) {
      throw new Error(`moveFile failed: source ${sourceKey} does not exist`)
    }
    const uploaded = await this.provider.uploadFile(targetKey, fileBuffer, options)
    try {
      await this.provider.deleteFile(sourceKey)
    }
    catch (error) {
      try {
        await this.provider.deleteFile(targetKey)
      }
      catch (rollbackError) {
        // The source stays, and the copy cannot be removed: say so, or the duplicate is never found.
        logger.main.error(
          `moveFile: 源文件 ${sourceKey} 删除失败，且无法删除已写入的 ${targetKey}；存储中留有重复文件`,
          rollbackError,
        )
      }
      throw error
    }
    return uploaded
  }

  addExcludeFilter(filter: (key: string) => boolean): void {
    this.excludeFilters.push(filter)
  }

  addExcludePrefix(prefix: string): void {
    const normalized = prefix.replaceAll('\\', '/').replace(/^\/+/, '')
    if (!normalized) {
      return
    }

    const effectivePrefix = normalized.endsWith('/') ? normalized : `${normalized}/`
    this.addExcludeFilter(key => key.startsWith(effectivePrefix))
  }

  /**
   * 获取当前使用的存储提供商
   * @returns 存储提供商实例
   */
  getProvider(): StorageProvider {
    return this.provider
  }

  /**
   * 切换存储提供商
   * @param config 新的存储配置
   */
  switchProvider(config: StorageConfig): void {
    this.provider = StorageFactory.createProvider(config)
    this.currentConfig = config
  }
}
