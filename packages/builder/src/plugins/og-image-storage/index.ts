import { Buffer } from 'node:buffer'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { ExifInfo } from '@afilmory/og-renderer'
import { OG_IMAGE_FILE_EXTENSION, OG_IMAGE_MIME_TYPE, renderOgImage } from '@afilmory/og-renderer'
import type { PhotoManifestItem } from '@afilmory/typing'
import type { SatoriOptions } from 'satori'

import type { Logger } from '../../logger/index.js'
import { workdir } from '../../path.js'
import { StorageManager } from '../../storage/index.js'
import type { S3CompatibleConfig, StorageConfig } from '../../storage/interfaces.js'
import type { ThumbnailPluginData } from '../thumbnail-storage/shared.js'
import { THUMBNAIL_PLUGIN_DATA_KEY } from '../thumbnail-storage/shared.js'
import type { BuilderPlugin, BuilderPluginHookContext } from '../types.js'
import type { CloudflareMiddlewareVendorConfig } from './vendors/cloudflare-moddleware.js'
import { CloudflareMiddlewareVendor } from './vendors/cloudflare-moddleware.js'
import type { OgVendor } from './vendors/types'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '../../../../..')
const ogAssetsDir = path.join(repoRoot, 'be/apps/core/src/modules/content/og/assets')

const PLUGIN_NAME = 'afilmory:og-image'
const RUN_STATE_KEY = 'state'
const DEFAULT_DIRECTORY = '.afilmory/og-images'
const DEFAULT_SITE_NAME = 'Photo Gallery'
const DEFAULT_ACCENT_COLOR = '#86c9ae'

type UploadableStorageConfig = Exclude<StorageConfig, { provider: 'eagle' }>

interface OgImagePluginOptions {
  enable?: boolean
  directory?: string
  storageConfig?: UploadableStorageConfig
  /** @deprecated The renderer always writes JPEG; legacy overrides are ignored. */
  contentType?: string
  siteName?: string
  accentColor?: string
  siteConfigPath?: string
  vendor?: OgVendorConfig
}

type OgVendorConfig = CloudflareMiddlewareVendorConfig

interface ResolvedPluginConfig {
  directory: string
  remotePrefix: string
  useDefaultStorage: boolean
  storageConfig: UploadableStorageConfig | null
  enabled: boolean
}

interface SiteMeta {
  siteName: string
  accentColor?: string
}

interface PluginRunState {
  uploaded: Set<string>
  urlCache: Map<string, string>
  fonts?: SatoriOptions['fonts'] | null
  siteMeta?: SiteMeta

}

function normalizeDirectory(directory: string | undefined): string {
  const value = directory?.trim() || DEFAULT_DIRECTORY
  const normalized = value.replaceAll('\\', '/').replaceAll(/^\/+|\/+$/g, '')
  return normalized || DEFAULT_DIRECTORY
}

/** A skipped item can reuse a card only when its recorded URL is in the current format. */
function hasCurrentOgImageUrl(ogImageUrl: string | null | undefined): boolean {
  if (!ogImageUrl) {
    return false
  }
  const pathname = ogImageUrl.split(/[?#]/, 1)[0] ?? ''
  return pathname.toLowerCase().endsWith(`.${OG_IMAGE_FILE_EXTENSION}`)
}

function trimSlashes(value: string | undefined | null): string | null {
  if (!value) {
    return null
  }
  const normalized = value.replaceAll('\\', '/').replaceAll(/^\/+|\/+$/g, '')
  return normalized.length > 0 ? normalized : null
}

function joinSegments(...segments: Array<string | null | undefined>): string {
  const filtered = segments
    .map(segment => (segment ?? '').replaceAll('\\', '/').replaceAll(/^\/+|\/+$/g, ''))
    .filter(segment => segment.length > 0)
  return filtered.join('/')
}

function resolveSiteConfigPath(siteConfigPath: string | undefined): string {
  if (!siteConfigPath) {
    return path.resolve(repoRoot, 'config.json')
  }
  return path.isAbsolute(siteConfigPath) ? siteConfigPath : path.resolve(repoRoot, siteConfigPath)
}

function resolveRemotePrefix(config: UploadableStorageConfig, directory: string): string {
  switch (config.provider) {
    case 's3':
    case 'oss':
    case 'cos': {
      const base = trimSlashes((config as S3CompatibleConfig).prefix)
      return joinSegments(base, directory)
    }
    default: {
      return joinSegments(directory)
    }
  }
}

/**
 * Get or initialize per-run caches to dedupe uploads and URL lookups.
 */
function getOrCreateRunState(container: Map<string, unknown>): PluginRunState {
  let state = container.get(RUN_STATE_KEY) as PluginRunState | undefined
  if (!state) {
    state = {
      uploaded: new Set<string>(),
      urlCache: new Map<string, string>(),
      fonts: null,
    }
    container.set(RUN_STATE_KEY, state)
  }
  return state
}

async function loadFontFile(fileName: string): Promise<Buffer | null> {
  const candidates = [
    path.join(ogAssetsDir, fileName),
    path.join(repoRoot, 'apps/core/src/modules/content/og/assets', fileName),
    path.join(repoRoot, 'core/src/modules/content/og/assets', fileName),
  ]

  for (const candidate of candidates) {
    const stats = await stat(candidate).catch(() => null)
    if (stats?.isFile()) {
      return await readFile(candidate)
    }
  }

  return null
}

/**
 * Load required fonts for Satori/resvg. Missing fonts cause the plugin to skip rendering.
 */
async function loadFonts(logger: Logger): Promise<SatoriOptions['fonts'] | null> {
  const geist = await loadFontFile('Geist-Medium.ttf')
  const harmony = await loadFontFile('HarmonyOS_Sans_SC_Medium.ttf')

  if (!geist || !harmony) {
    logger.main.warn('OG image plugin: fonts not found, skip rendering for this run.')
    return null
  }

  return [
    {
      name: 'Geist',
      data: geist,
      style: 'normal',
      weight: 400,
    },
    {
      name: 'HarmonyOS Sans SC',
      data: harmony,
      style: 'normal',
      weight: 400,
    },
  ]
}

/**
 * Resolve site branding from a JSON config file, with sane fallbacks when the file is absent.
 */
async function loadSiteMeta(options: OgImagePluginOptions, logger: Logger): Promise<SiteMeta> {
  const fallback: SiteMeta = {
    siteName: options.siteName?.trim() || DEFAULT_SITE_NAME,
    accentColor: options.accentColor?.trim() || DEFAULT_ACCENT_COLOR,
  }

  const siteConfigPath = resolveSiteConfigPath(options.siteConfigPath)

  try {
    const raw = await readFile(siteConfigPath, 'utf8')
    const parsed = JSON.parse(raw) as Partial<{ name: string, title: string, accentColor: string }>

    return {
      siteName: parsed.name?.trim() || parsed.title?.trim() || fallback.siteName,
      accentColor: parsed.accentColor?.trim() || fallback.accentColor,
    }
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.main.info(`OG image plugin: using fallback site meta (${siteConfigPath} not readable: ${message}).`)
    return fallback
  }
}

function bufferToDataUrl(buffer: Buffer, contentType: string): string {
  const base64 = buffer.toString('base64')
  return `data:${contentType};base64,${base64}`
}

function guessContentType(thumbnailUrl: string): string {
  const lowered = thumbnailUrl.toLowerCase()
  if (lowered.endsWith('.png')) {
    return 'image/png'
  }
  if (lowered.endsWith('.webp')) {
    return 'image/webp'
  }
  return 'image/jpeg'
}

async function resolveThumbnailDataUrl(
  item: PhotoManifestItem,
  pluginData: ThumbnailPluginData | undefined,
  logger: Logger,
): Promise<string | null> {
  // Prefer the in-memory thumbnail to avoid extra reads; fall back to URLs when needed.
  if (pluginData?.buffer) {
    return bufferToDataUrl(pluginData.buffer, 'image/jpeg')
  }

  const thumbnailUrl = pluginData?.localUrl || item.thumbnailUrl
  if (!thumbnailUrl) {
    return null
  }

  const contentType = guessContentType(thumbnailUrl)

  if (/^https?:\/\//i.test(thumbnailUrl)) {
    try {
      const response = await fetch(thumbnailUrl)
      if (response.ok) {
        const arrayBuffer = await response.arrayBuffer()
        return bufferToDataUrl(Buffer.from(arrayBuffer), response.headers.get('content-type') ?? contentType)
      }
    }
    catch (error) {
      logger.thumbnail?.warn?.(`OG image plugin: failed to fetch remote thumbnail ${thumbnailUrl}`, error)
    }
  }

  const normalized = thumbnailUrl.replace(/^\/+/, '')
  const localPath = path.join(workdir, 'public', normalized)

  try {
    const localBuffer = await readFile(localPath)
    return bufferToDataUrl(localBuffer, contentType)
  }
  catch (error) {
    logger.thumbnail?.debug?.(`OG image plugin: could not read local thumbnail ${localPath}`, error)
    return null
  }
}

function formatDate(input?: string | null): string | undefined {
  if (!input) {
    return undefined
  }

  const timestamp = Date.parse(input)
  if (Number.isNaN(timestamp)) {
    return undefined
  }

  return new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

/**
 * Build a lightweight EXIF summary for display; returns null when nothing meaningful is present.
 */
function buildExifInfo(photo: PhotoManifestItem): ExifInfo | null {
  const { exif } = photo
  if (!exif) {
    return null
  }

  const focalLength = exif.FocalLengthIn35mmFormat || exif.FocalLength
  const aperture = exif.FNumber ? `f/${exif.FNumber}` : null
  const iso = exif.ISO ?? null
  const shutterSpeed = exif.ExposureTime ? `${exif.ExposureTime}s` : null
  const camera
    = exif.Make && exif.Model ? `${exif.Make.trim()} ${exif.Model.trim()}`.trim() : (exif.Model ?? exif.Make ?? null)

  if (!focalLength && !aperture && !iso && !shutterSpeed && !camera) {
    return null
  }

  return {
    focalLength: focalLength ?? null,
    aperture,
    iso,
    shutterSpeed,
    camera,
  }
}

function getPhotoDimensions(photo: PhotoManifestItem) {
  return {
    width: photo.width || 1,
    height: photo.height || 1,
  }
}

function createVendor(config: OgVendorConfig): OgVendor {
  switch (config.type) {
    case 'cloudflare-middleware': {
      return new CloudflareMiddlewareVendor(config)
    }
    default: {
      throw new Error(`Unknown OG vendor type: ${String((config as { type?: string }).type)}`)
    }
  }
}

/**
 * Render Open Graph images for processed photos and upload them to remote storage.
 *
 * The plugin reuses generated thumbnails as the image source, injects light EXIF
 * metadata, and caches uploads/URLs during a single builder run to reduce storage
 * churn.
 */
export default function ogImagePlugin(options: OgImagePluginOptions = {}): BuilderPlugin {
  let resolved: ResolvedPluginConfig | null = null
  let externalStorageManager: StorageManager | null = null
  let vendor: OgVendor | null = null

  async function renderCard(
    builder: BuilderPluginHookContext<'afterPhotoProcess'>['builder'],
    item: PhotoManifestItem | null,
    type: BuilderPluginHookContext<'afterPhotoProcess'>['payload']['result']['type'],
    buildOptions: BuilderPluginHookContext<'afterPhotoProcess'>['payload']['options'],
    pluginData: Record<string, unknown>,
    runShared: Map<string, unknown>,
    logger: Logger,
  ) {
    if (!resolved || !resolved.enabled) {
      return
    }

    if (!item) {
      return
    }

    if (type === 'skipped' && !buildOptions.isForceMode && !buildOptions.isForceManifest && hasCurrentOgImageUrl(item.ogImageUrl)) {
      return
    }

    const storageManager = resolved.useDefaultStorage ? builder.getStorageManager() : externalStorageManager
    if (!storageManager) {
      logger.main.warn('OG image plugin could not resolve storage manager. Skipping upload.')
      return
    }

    const state = getOrCreateRunState(runShared)

    if (!state.siteMeta) {
      state.siteMeta = await loadSiteMeta(options, logger)
    }

    if (!state.fonts) {
      state.fonts = await loadFonts(logger)
    }

    const { fonts } = state
    if (!fonts) {
      return
    }

    const remoteKey = joinSegments(resolved.remotePrefix, `${item.id}.${OG_IMAGE_FILE_EXTENSION}`)

    const thumbnailData = pluginData[THUMBNAIL_PLUGIN_DATA_KEY] as ThumbnailPluginData | undefined
    const thumbnailSrc = await resolveThumbnailDataUrl(item, thumbnailData, logger)
    const exifInfo = buildExifInfo(item)
    const formattedDate = formatDate(item.exif?.DateTimeOriginal ?? item.lastModified)

    try {
      const image = await renderOgImage({
        template: {
          photoTitle: item.title || item.id || 'Untitled Photo',
          siteName: state.siteMeta.siteName || DEFAULT_SITE_NAME,
          tags: (item.tags ?? []).slice(0, 3),
          formattedDate,
          exifInfo,
          thumbnailSrc,
          photoDimensions: getPhotoDimensions(item),
          accentColor: state.siteMeta.accentColor ?? DEFAULT_ACCENT_COLOR,
        },
        fonts,
      })

      const stateForUpload = state
      if (
        !stateForUpload.uploaded.has(remoteKey)
        || buildOptions.isForceMode
        || buildOptions.isForceManifest
      ) {
        try {
          await storageManager.uploadFile(remoteKey, Buffer.from(image), {
            contentType: OG_IMAGE_MIME_TYPE,
          })
          stateForUpload.uploaded.add(remoteKey)
        }
        catch (error) {
          logger.main.error(`OG image plugin: failed to upload ${remoteKey}`, error)
          return
        }
      }

      let remoteUrl = stateForUpload.urlCache.get(remoteKey)
      if (!remoteUrl) {
        try {
          remoteUrl = await storageManager.generatePublicUrl(remoteKey)
          stateForUpload.urlCache.set(remoteKey, remoteUrl)
        }
        catch (error) {
          logger.main.error(`OG image plugin: failed to generate URL for ${remoteKey}`, error)
          return
        }
      }

      item.ogImageUrl = remoteUrl
    }
    catch (error) {
      logger.main.error(`OG image plugin: failed to render OG image for ${item.id}`, error)
    }
  }

  return {
    name: PLUGIN_NAME,
    hooks: {
      onInit: ({ builder, config, logger }) => {
        const enable = options.enable ?? true
        const directory = normalizeDirectory(options.directory)
        if (options.contentType && options.contentType !== OG_IMAGE_MIME_TYPE) {
          logger.main.warn(`OG image plugin: ignoring legacy contentType "${options.contentType}"; renderer writes ${OG_IMAGE_MIME_TYPE}.`)
        }

        if (options.vendor && !vendor) {
          try {
            vendor = createVendor(options.vendor)
          }
          catch (error) {
            logger.main.error('OG image plugin: failed to initialize vendor config.', error)
            throw error
          }
        }

        if (!enable) {
          resolved = {
            directory,
            remotePrefix: '',
            useDefaultStorage: true,
            storageConfig: null,
            enabled: false,
          }
          return
        }

        const fallbackStorage = config.user?.storage ?? builder.getStorageConfig()
        const storageConfig = (options.storageConfig ?? fallbackStorage) as StorageConfig

        if (storageConfig.provider === 'eagle') {
          logger.main.warn('OG image plugin does not support Eagle storage provider; plugin disabled.')
          resolved = {
            directory,
            remotePrefix: '',
            useDefaultStorage: !options.storageConfig,
            storageConfig: null,
            enabled: false,
          }
          return
        }

        const uploadableConfig = storageConfig as UploadableStorageConfig
        const remotePrefix = resolveRemotePrefix(uploadableConfig, directory)

        resolved = {
          directory,
          remotePrefix,
          useDefaultStorage: !options.storageConfig,
          storageConfig: uploadableConfig,
          enabled: true,
        }

        if (!options.storageConfig) {
          builder.getStorageManager().addExcludePrefix(remotePrefix)
        }
        else {
          externalStorageManager = new StorageManager(uploadableConfig)
        }
      },
      afterPhotoProcess: async ({ builder, payload, runShared, logger }) => {
        await renderCard(builder, payload.result.item, payload.result.type, payload.options, payload.context.pluginData, runShared, logger)
      },
      beforeAddManifestItem: async ({ builder, payload, runShared, logger }) => {
        // Unchanged entries bypass the photo processing lifecycle entirely.
        // Keep the old URL until a new upload completes successfully.
        if (payload.resultType === 'skipped' && !hasCurrentOgImageUrl(payload.item.ogImageUrl)) {
          await renderCard(builder, payload.item, payload.resultType, payload.options, payload.pluginData, runShared, logger)
        }
      },
      afterBuild: async ({ logger }) => {
        if (!vendor) {
          return
        }

        try {
          await vendor.build({ repoRoot, logger })
        }
        catch (error) {
          logger.main.error('OG image plugin: vendor build step failed.', error)
        }
      },
    },
  }
}

export type { OgImagePluginOptions, OgVendorConfig }

export { type CloudflareMiddlewareVendorConfig } from './vendors/cloudflare-moddleware.js'
export { type OgVendorKind } from './vendors/types.js'
