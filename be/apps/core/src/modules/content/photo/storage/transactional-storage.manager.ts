import type { Buffer } from 'node:buffer'

import type {
  StorageConfig,
  StorageObject,
  StorageUploadOptions,
  StorageUploadProgress,
} from '@afilmory/builder/storage/interfaces.js'
import { StorageManager } from '@afilmory/builder/storage/manager.js'

type StagedUpload = {
  key: string
  data: Buffer
  options?: StorageUploadOptions
  placeholder: StorageObject
}

export type TransactionalUploadProgressEvent = StorageUploadProgress & {
  index: number
  total: number
}

type FlushUploadsOptions = {
  onProgress?: (event: TransactionalUploadProgressEvent) => Promise<void> | void
}

export class TransactionalStorageManager extends StorageManager {
  private readonly prefetchedBuffers = new Map<string, Buffer>()
  private pendingUploads: StagedUpload[] = []
  /** Flushed objects that no committed record owns yet; a rollback deletes exactly these. */
  private readonly persistedUploads = new Map<string, StorageObject>()
  /** Keys this upload overwrites on behalf of an already committed record; never rolled back. */
  private readonly protectedKeys = new Set<string>()

  constructor(config: StorageConfig) {
    super(config)
  }

  stagePrefetchedBuffer(key: string, data: Buffer): void {
    this.prefetchedBuffers.set(key, data)
  }

  clearPrefetchedBuffer(key: string): void {
    this.prefetchedBuffers.delete(key)
  }

  hasPendingUploads(): boolean {
    return this.pendingUploads.length > 0
  }

  /** Keys the next flush writes that a rollback would delete. */
  pendingKeys(): string[] {
    return [...new Set(this.pendingUploads.map(entry => entry.key))].filter(key => !this.protectedKeys.has(key))
  }

  /**
   * Marks keys that belong to a committed record (an existing photo's thumbnail being regenerated):
   * they are written like any upload but a rollback leaves them in place.
   */
  protectKeys(keys: readonly string[]): void {
    for (const key of keys) {
      this.protectedKeys.add(key)
    }
  }

  /** Called once a record owning these keys has committed, so a later rollback cannot delete them. */
  commitUploads(keys: readonly (string | null | undefined)[]): void {
    for (const key of keys) {
      if (key) {
        this.persistedUploads.delete(key)
      }
    }
  }

  override async getFile(key: string): Promise<Buffer | null> {
    const staged = this.prefetchedBuffers.get(key)
    if (staged) {
      return staged
    }
    return await super.getFile(key)
  }

  stageUpload(key: string, data: Buffer, options?: StorageUploadOptions): StorageObject {
    const placeholder: StorageObject = {
      key,
      size: data.length,
      lastModified: new Date(),
    }

    this.pendingUploads.push({ key, data, options, placeholder })
    return placeholder
  }

  override async uploadFile(key: string, data: Buffer, options?: StorageUploadOptions): Promise<StorageObject> {
    return this.stageUpload(key, data, options)
  }

  async flushUploads(options?: FlushUploadsOptions): Promise<void> {
    if (this.pendingUploads.length === 0) {
      return
    }

    const uploads = this.pendingUploads
    this.pendingUploads = []

    for (let index = 0; index < uploads.length; index += 1) {
      const entry = uploads[index]
      const baseEvent = {
        key: entry.key,
        size: entry.data.byteLength,
        index: index + 1,
        total: uploads.length,
      }

      const forwardProgressHandler
        = options?.onProgress || entry.options?.onProgress
          ? async (progress: StorageUploadProgress) => {
            if (entry.options?.onProgress) {
              await entry.options.onProgress(progress)
            }
            if (options?.onProgress) {
              await options.onProgress({
                ...progress,
                index: baseEvent.index,
                total: baseEvent.total,
                size: progress.size ?? baseEvent.size,
              })
            }
          }
          : undefined

      const uploadOptions = forwardProgressHandler
        ? { ...entry.options, onProgress: forwardProgressHandler }
        : entry.options
      const uploaded: StorageObject = await super.uploadFile(entry.key, entry.data, uploadOptions)

      if (!this.protectedKeys.has(entry.key)) {
        this.persistedUploads.set(entry.key, uploaded)
      }

      entry.placeholder.size = uploaded.size
      entry.placeholder.etag = uploaded.etag
      entry.placeholder.lastModified = uploaded.lastModified
    }
  }

  /**
   * Deletes what was flushed but never committed. Returns the keys it could not delete, which the
   * caller must leave to a sweeper (their upload intents) rather than forget.
   */
  async rollbackUploads(): Promise<{ deleted: string[], failed: Array<{ key: string, error: unknown }> }> {
    this.pendingUploads = []
    const uploadedKeys = Array.from(this.persistedUploads.keys())
    this.persistedUploads.clear()
    const deleted: string[] = []
    const failed: Array<{ key: string, error: unknown }> = []
    for (const key of uploadedKeys) {
      try {
        await super.deleteFile(key)
        deleted.push(key)
      }
      catch (error) {
        failed.push({ key, error })
      }
    }
    return { deleted, failed }
  }
}
