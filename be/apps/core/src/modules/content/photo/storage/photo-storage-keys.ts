import type { StorageConfig } from '@afilmory/builder'
import { DEFAULT_DIRECTORY as DEFAULT_THUMBNAIL_DIRECTORY } from '@afilmory/builder/plugins/thumbnail-storage/shared.js'
import type { ManagedStorageConfig, S3CompatibleConfig } from '@afilmory/builder/storage/interfaces.js'
import type { PhotoAssetManifest } from '@afilmory/db'

import { joinSegments, normalizePath } from './storage.utils'

/**
 * Where the thumbnail plugin writes a photo's thumbnail: `.afilmory/thumbnails/<photoId>.jpg`,
 * under the bucket prefix on S3-compatible storage (other providers apply their prefix themselves).
 */
export function thumbnailKeyFor(storageConfig: Pick<StorageConfig, 'provider'>, photoId: string): string {
  const isS3Compatible
    = storageConfig.provider === 's3' || storageConfig.provider === 'oss' || storageConfig.provider === 'cos'
  const base = isS3Compatible ? normalizePath((storageConfig as S3CompatibleConfig).prefix) : ''
  return joinSegments(base, DEFAULT_THUMBNAIL_DIRECTORY, `${photoId}.jpg`)
}

/** The live photo video key a manifest names; never derived from the photo key. */
export function livePhotoVideoKey(manifest: PhotoAssetManifest | null | undefined): string | null {
  const video = manifest?.data?.video
  if (!video || video.type !== 'live-photo' || !video.s3Key) {
    return null
  }
  const key = normalizePath(video.s3Key)
  return key || null
}

/** The provider id quota references are recorded under, for a managed storage config. */
export function managedProviderKeyOf(storageConfig: StorageConfig): string | null {
  if (storageConfig.provider !== 'managed') {
    return null
  }
  const managedConfig = storageConfig as ManagedStorageConfig
  const providerKey = (managedConfig.providerKey ?? managedConfig.upstream.provider)?.trim()
  return providerKey || null
}
