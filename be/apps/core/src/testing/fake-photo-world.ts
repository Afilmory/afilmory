import { Buffer } from 'node:buffer'

import type { StorageConfig, StorageObject } from '@afilmory/builder'

import type { FakeQuery } from './fake-drizzle'
import { createFakeDb, matchesWhere } from './fake-drizzle'

type Row = Record<string, unknown>

const VIDEO_KEY_PATTERN = /\.(?:mov|mp4)$/i
const EXTENSION_PATTERN = /\.[^.]+$/

/** Natural keys the real tables enforce with unique constraints, used for upserts. */
const CONFLICT_KEYS: Record<string, string[]> = {
  photo_asset: ['tenantId', 'storageKey'],
  managed_storage_file_reference: ['tenantId', 'storageKey'],
}

const TABLE_DEFAULTS: Record<string, Row> = {
  storage_deletion_outbox: { status: 'pending', attempts: 0, lastError: null, photoId: null },
}

export interface FakeBucket {
  objects: Map<string, { size: number }>
  /** Keys whose next delete throws, to simulate a storage outage. */
  failingDeletes: Set<string>
  /** Keys whose next upload throws. */
  failingUploads: Set<string>
  deleted: string[]
  uploaded: string[]
}

/**
 * Tables and storage buckets for tests of code that keeps rows and files in step. Buckets are
 * keyed by the storage config's `provider`, so `managed` and a tenant's own `s3` are separate.
 */
export function createPhotoWorld() {
  const tables: Record<string, Row[]> = {}
  const buckets = new Map<string, FakeBucket>()
  let sequence = 0
  /** Storage keys whose `photo_asset` insert fails, as a database outage would. */
  const failingInserts = new Set<string>()
  /** Tables whose every insert fails. */
  const failingTables = new Set<string>()

  const table = (name: string): Row[] => {
    tables[name] ??= []
    return tables[name]
  }

  const bucket = (id: string): FakeBucket => {
    let found = buckets.get(id)
    if (!found) {
      found = { objects: new Map(), failingDeletes: new Set(), failingUploads: new Set(), deleted: [], uploaded: [] }
      buckets.set(id, found)
    }
    return found
  }

  const handle = (query: FakeQuery): unknown => {
    if (!query.table) {
      return []
    }
    const rows = table(query.table)
    switch (query.kind) {
      case 'select': {
        // Copies, as a real driver returns: callers must not see later writes through old reads.
        return rows.filter(row => matchesWhere(query, row)).map(row => structuredClone(row))
      }
      case 'insert': {
        if (failingTables.has(query.table)) {
          throw new Error(`insert into ${query.table} failed`)
        }
        if (
          query.table === 'photo_asset'
          && query.values.some(values => failingInserts.has(values.storageKey as string))
        ) {
          throw new Error('connection terminated')
        }
        const inserted: Row[] = []
        for (const values of query.values) {
          const keys = CONFLICT_KEYS[query.table]
          const existing = keys ? rows.find(row => keys.every(key => row[key] === values[key])) : undefined
          if (existing) {
            if (query.onConflict === 'update') {
              const { id: _id, createdAt: _createdAt, ...rest } = values
              Object.assign(existing, rest)
              inserted.push(existing)
              continue
            }
            if (query.onConflict === 'nothing') {
              continue
            }
            const error = new Error(`duplicate key value violates unique constraint on ${query.table}`) as Error & {
              code: string
            }
            error.code = '23505'
            throw error
          }
          sequence += 1
          const row = { ...TABLE_DEFAULTS[query.table], id: `${query.table}-${sequence}`, ...values }
          rows.push(row)
          inserted.push(row)
        }
        return inserted
      }
      case 'update': {
        if (failingTables.has(query.table)) {
          throw new Error(`update of ${query.table} failed`)
        }
        const updated = rows.filter(row => matchesWhere(query, row))
        for (const row of updated) {
          Object.assign(row, query.set)
        }
        return updated.map(row => structuredClone(row))
      }
      case 'delete': {
        const removed = rows.filter(row => matchesWhere(query, row))
        tables[query.table] = rows.filter(row => !removed.includes(row))
        return removed
      }
      default: {
        return []
      }
    }
  }

  const db = createFakeDb(handle, {
    snapshot: () => structuredClone(tables),
    restore: (snapshot) => {
      for (const key of Object.keys(tables)) {
        delete tables[key]
      }
      Object.assign(tables, snapshot as Record<string, Row[]>)
    },
  })

  /** A storage manager over one bucket, with the subset of `StorageManager` the services use. */
  const storageManager = (config: Pick<StorageConfig, 'provider'>) => {
    const target = bucket(config.provider)
    const toObject = (key: string): StorageObject => ({ key, size: target.objects.get(key)?.size })
    const manager = {
      async exists(key: string) {
        return target.objects.has(key)
      },
      async getFile(key: string) {
        return target.objects.has(key) ? Buffer.from(key) : null
      },
      async listImages() {
        return [...target.objects.keys()]
          .filter(key => !key.includes('.afilmory/') && !VIDEO_KEY_PATTERN.test(key))
          .map(toObject)
      },
      async listAllFiles() {
        return Array.from(target.objects.keys(), toObject)
      },
      async detectLivePhotos() {
        return new Map<string, StorageObject>()
      },
      async generatePublicUrl(key: string) {
        return `https://${config.provider}.example/${key}`
      },
      async uploadFile(key: string, data: Buffer) {
        if (target.failingUploads.delete(key)) {
          throw new Error(`upload failed: ${key}`)
        }
        target.objects.set(key, { size: data.byteLength })
        target.uploaded.push(key)
        return toObject(key)
      },
      async deleteFile(key: string) {
        if (target.failingDeletes.delete(key)) {
          throw new Error(`delete failed: ${key}`)
        }
        target.objects.delete(key)
        target.deleted.push(key)
      },
      async deleteFolder(prefix: string) {
        for (const key of [...target.objects.keys()]) {
          if (!prefix || key.startsWith(`${prefix}/`)) {
            if (target.failingDeletes.delete(key)) {
              throw new Error(`delete failed: ${key}`)
            }
            target.objects.delete(key)
            target.deleted.push(key)
          }
        }
      },
      async copyFile(sourceKey: string, targetKey: string) {
        const object = target.objects.get(sourceKey)
        if (!object) {
          throw new Error(`copy failed: ${sourceKey} does not exist`)
        }
        if (target.failingUploads.delete(targetKey)) {
          throw new Error(`copy failed: ${targetKey}`)
        }
        target.objects.set(targetKey, { ...object })
        target.uploaded.push(targetKey)
        return toObject(targetKey)
      },
      async moveFile(sourceKey: string, targetKey: string) {
        const object = target.objects.get(sourceKey)
        if (!object) {
          throw new Error(`move failed: ${sourceKey} does not exist`)
        }
        if (target.failingUploads.delete(targetKey)) {
          throw new Error(`move failed: ${targetKey}`)
        }
        target.objects.delete(sourceKey)
        target.objects.set(targetKey, object)
        return toObject(targetKey)
      },
    }
    return manager
  }

  return {
    db,
    dbAccessor: { get: () => db },
    tables,
    table,
    bucket,
    storageManager,
    failingInserts,
    failingTables,
    /** Puts objects into a bucket. */
    put(bucketId: string, ...keys: string[]) {
      for (const key of keys) {
        bucket(bucketId).objects.set(key, { size: 1 })
      }
    },
    keys(bucketId: string): string[] {
      return [...bucket(bucketId).objects.keys()].sort()
    },
  }
}

export type PhotoWorld = ReturnType<typeof createPhotoWorld>

export function photoRow(overrides: Row & { storageKey: string }): Row {
  const photoId
    = (overrides.photoId as string | undefined) ?? overrides.storageKey.split('/').pop()!.replace(EXTENSION_PATTERN, '')
  return {
    id: `asset-${photoId}`,
    tenantId: 'tenant-1',
    photoId,
    storageProvider: 'managed',
    size: 1,
    etag: null,
    lastModified: null,
    metadataHash: null,
    syncStatus: 'synced',
    conflictReason: null,
    conflictPayload: null,
    manifest: {
      version: 'v10',
      data: { id: photoId, s3Key: overrides.storageKey, thumbnailUrl: `https://cdn.example/${photoId}.jpg`, tags: [] },
    },
    ...overrides,
  }
}
