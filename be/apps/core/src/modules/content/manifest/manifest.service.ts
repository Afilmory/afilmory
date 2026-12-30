import { createHash } from 'node:crypto'

import type { AfilmoryManifest, CameraInfo, LensInfo, PhotoManifestItem } from '@afilmory/builder'
import { CURRENT_MANIFEST_VERSION, migrateManifest } from '@afilmory/builder'
import type { ManifestVersion } from '@afilmory/builder/manifest/version.js'
import type { PhotoAssetManifest } from '@afilmory/db'
import { CURRENT_PHOTO_MANIFEST_VERSION, photoAssets } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { createLogger } from '@tsuki-hono/common'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { ManifestSyncService } from '../manifest-sync/manifest-sync.service'
import { revisionETag } from '../manifest-sync/manifest-sync.types'
import { ensureCurrentPhotoAssetManifest } from './manifest-migration.helper'
import type { SearchCandidate } from './manifest-search'
import { selectSearchPage } from './manifest-search'

export function computeManifestETag(maxUpdatedAt: string | null, photoCount: number): string {
  const hash = createHash('sha256')
    .update(`${maxUpdatedAt ?? ''}:${photoCount}`)
    .digest('hex')
  return `"${hash}"`
}

export function computeRevisionETag(revision: number): string {
  return revisionETag(revision)
}

export interface AfilmorySearchQuery {
  tags?: string[]
  tagMode?: 'union' | 'intersection'
  cameras?: string[]
  lenses?: string[]
  rating?: number
  from?: string
  to?: string
  sort?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

export interface AfilmorySearchResult {
  data: PhotoManifestItem[]
  total: number
}

@injectable()
export class ManifestService {
  private readonly logger = createLogger('ManifestService')

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly manifestSyncService: ManifestSyncService,
  ) {}

  async getManifestRevision(): Promise<number> {
    return await this.manifestSyncService.getRevision()
  }

  async getManifestETag(): Promise<string> {
    return revisionETag(await this.getManifestRevision())
  }

  async getManifest(): Promise<AfilmoryManifest> {
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()

    const records = await db
      .select({
        id: photoAssets.id,
        manifest: photoAssets.manifest,
      })
      .from(photoAssets)
      .where(and(eq(photoAssets.tenantId, tenant.tenant.id), inArray(photoAssets.syncStatus, ['synced', 'conflict'])))

    if (records.length === 0) {
      return {
        version: CURRENT_PHOTO_MANIFEST_VERSION,
        data: [],
        cameras: [],
        lenses: [],
      }
    }

    const items: PhotoManifestItem[] = []
    const upgrades: Array<{ id: string, manifest: PhotoAssetManifest }> = []

    for (const record of records) {
      const { manifest, changed } = ensureCurrentPhotoAssetManifest(record.manifest)
      if (!manifest) {
        continue
      }

      if (changed) {
        upgrades.push({ id: record.id, manifest })
      }

      items.push(structuredClone(manifest.data))
    }

    if (upgrades.length > 0) {
      await this.persistManifestUpgrades(upgrades)
    }

    const sorted = this.sortByDateDesc(items)
    const manifest = this.ensureCurrentManifestVersion({
      version: upgrades.length > 0 ? CURRENT_MANIFEST_VERSION : this.resolveManifestVersion(records),
      data: sorted,
      cameras: [],
      lenses: [],
    })

    const cameras = this.buildCameraCollection(manifest.data)
    const lenses = this.buildLensCollection(manifest.data)

    return {
      ...manifest,
      cameras,
      lenses,
    }
  }

  async getPhotosByIds(photoIds: string[]): Promise<PhotoManifestItem[]> {
    if (photoIds.length === 0) {
      return []
    }
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()

    const records = await db
      .select({
        id: photoAssets.id,
        manifest: photoAssets.manifest,
      })
      .from(photoAssets)
      .where(
        and(
          eq(photoAssets.tenantId, tenant.tenant.id),
          inArray(photoAssets.photoId, photoIds),
          inArray(photoAssets.syncStatus, ['synced', 'conflict']),
        ),
      )

    if (records.length === 0) {
      return []
    }

    const itemMap = new Map<string, PhotoManifestItem>()
    const upgrades: Array<{ id: string, manifest: PhotoAssetManifest }> = []

    for (const record of records) {
      const { manifest, changed } = ensureCurrentPhotoAssetManifest(record.manifest)
      if (!manifest) {
        continue
      }
      if (changed) {
        upgrades.push({ id: record.id, manifest })
      }

      const normalized = structuredClone(manifest.data)
      itemMap.set(normalized.id, normalized)
    }

    if (upgrades.length > 0) {
      await this.persistManifestUpgrades(upgrades)
    }

    return photoIds.map(id => itemMap.get(id)).filter((p): p is PhotoManifestItem => Boolean(p))
  }

  /**
   * Reads only the fields a search filters and sorts on, then loads full data for the requested page,
   * so a request for a few photos no longer reads and upgrades every manifest in the gallery.
   */
  async searchPhotos(query: AfilmorySearchQuery): Promise<AfilmorySearchResult> {
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()
    const data = sql`${photoAssets.manifest} -> 'data'`
    const exif = sql`${data} -> 'exif'`

    const rows = await db
      .select({
        id: photoAssets.photoId,
        fields: sql<Omit<SearchCandidate, 'id'>>`jsonb_build_object(
          'tags', ${data} -> 'tags',
          'dateTaken', ${data} -> 'dateTaken',
          'lastModified', ${data} -> 'lastModified',
          'exif', jsonb_build_object(
            'Make', ${exif} -> 'Make',
            'Model', ${exif} -> 'Model',
            'LensMake', ${exif} -> 'LensMake',
            'LensModel', ${exif} -> 'LensModel',
            'Rating', ${exif} -> 'Rating',
            'DateTimeOriginal', ${exif} -> 'DateTimeOriginal'
          )
        )`,
      })
      .from(photoAssets)
      .where(
        and(
          eq(photoAssets.tenantId, tenant.tenant.id),
          inArray(photoAssets.syncStatus, ['synced', 'conflict']),
          sql`jsonb_typeof(${data}) = 'object'`,
        ),
      )

    const page = selectSearchPage(
      rows.map(row => ({ id: row.id, ...row.fields })),
      query,
    )
    return { data: await this.getPhotosByIds(page.ids), total: page.total }
  }

  async getPhoto(photoId: string): Promise<PhotoManifestItem | null> {
    const tenant = requireTenantContext()
    const db = this.dbAccessor.get()

    const records = await db
      .select({
        id: photoAssets.id,
        manifest: photoAssets.manifest,
      })
      .from(photoAssets)
      .where(
        and(
          eq(photoAssets.tenantId, tenant.tenant.id),
          eq(photoAssets.photoId, photoId),
          inArray(photoAssets.syncStatus, ['synced', 'conflict']),
        ),
      )
      .limit(1)

    if (records.length === 0) {
      return null
    }

    const record = records[0]!
    const { manifest, changed } = ensureCurrentPhotoAssetManifest(record.manifest)
    if (!manifest) {
      return null
    }

    if (changed) {
      await this.persistManifestUpgrades([{ id: record.id, manifest }])
    }

    return structuredClone(manifest.data)
  }

  private resolveManifestVersion(
    records: Array<{ manifest: { version: ManifestVersion | string } | null }>,
  ): ManifestVersion {
    for (const record of records) {
      const version = record.manifest?.version
      if (typeof version === 'string' && version.length > 0) {
        return version as ManifestVersion
      }
    }
    return CURRENT_PHOTO_MANIFEST_VERSION
  }

  private ensureCurrentManifestVersion(manifest: AfilmoryManifest): AfilmoryManifest {
    if (manifest.version === CURRENT_MANIFEST_VERSION) {
      return manifest
    }

    try {
      return migrateManifest(manifest, CURRENT_MANIFEST_VERSION)
    }
    catch (error) {
      this.logger.warn('Manifest migration failed; returning original payload', { error })
      return manifest
    }
  }

  private async persistManifestUpgrades(upgrades: Array<{ id: string, manifest: PhotoAssetManifest }>): Promise<void> {
    if (upgrades.length === 0) {
      return
    }

    const db = this.dbAccessor.get()
    for (const entry of upgrades) {
      try {
        await db
          .update(photoAssets)
          .set({
            manifest: entry.manifest,
            manifestVersion: entry.manifest.version,
          })
          .where(eq(photoAssets.id, entry.id))
      }
      catch (error) {
        this.logger.warn('Failed to persist manifest upgrade', { photoAssetId: entry.id, error })
      }
    }
  }

  private sortByDateDesc(items: PhotoManifestItem[]): PhotoManifestItem[] {
    return [...items].sort((a, b) => this.toTimestamp(b.dateTaken) - this.toTimestamp(a.dateTaken))
  }

  private toTimestamp(value: string | null | undefined): number {
    if (!value) {
      return 0
    }
    const time = Date.parse(value)
    return Number.isNaN(time) ? 0 : time
  }

  private buildCameraCollection(manifest: PhotoManifestItem[]): CameraInfo[] {
    const cameraMap = new Map<string, CameraInfo>()

    for (const photo of manifest) {
      const make = photo.exif?.Make?.trim()
      const model = photo.exif?.Model?.trim()
      if (!make || !model) {
        continue
      }

      const displayName = `${make} ${model}`
      if (!cameraMap.has(displayName)) {
        cameraMap.set(displayName, {
          make,
          model,
          displayName,
        })
      }
    }

    return Array.from(cameraMap.values()).sort((a, b) => a.displayName.localeCompare(b.displayName))
  }

  private buildLensCollection(manifest: PhotoManifestItem[]): LensInfo[] {
    const lensMap = new Map<string, LensInfo>()

    for (const photo of manifest) {
      const lensModel = photo.exif?.LensModel?.trim()
      if (!lensModel) {
        continue
      }

      const lensMake = photo.exif?.LensMake?.trim()
      const displayName = lensMake ? `${lensMake} ${lensModel}` : lensModel

      if (!lensMap.has(displayName)) {
        lensMap.set(displayName, {
          make: lensMake,
          model: lensModel,
          displayName,
        })
      }
    }

    return Array.from(lensMap.values()).sort((a, b) => a.displayName.localeCompare(b.displayName))
  }
}
