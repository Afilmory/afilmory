import type { PhotoManifestItem } from '@afilmory/builder'
import { describe, expect, it } from 'vitest'

import {
  collectReachableKeys,
  describePlanLossOnProjection,
  parseStorageMigrateManagedCliArgs,
  planObjectCopies,
  rewriteManifestUrls,
} from './storage-migrate-managed.helper'

const SOURCE = 'https://r2.example.com'
const TARGET = 'https://object.example.com/tenant-1'

function item(overrides: Partial<PhotoManifestItem> = {}): PhotoManifestItem {
  return {
    id: 'IMG_1',
    title: 'IMG_1',
    description: '',
    dateTaken: '2026-01-01T00:00:00.000Z',
    tags: [],
    format: 'heic',
    originalUrl: `${SOURCE}/人文/IMG_1.HEIC`,
    thumbnailUrl: `${SOURCE}/.afilmory/thumbnails/IMG_1.jpg`,
    thumbHash: null,
    width: 1,
    height: 1,
    aspectRatio: 1,
    s3Key: '人文/IMG_1.HEIC',
    lastModified: '2026-01-01T00:00:00.000Z',
    size: 1,
    exif: null,
    keywords: [],
    regions: [],
    toneAnalysis: null,
    location: null,
    ...overrides,
  }
}

function resolverFor(keys: string[]) {
  const map = new Map<string, string>()
  for (const key of keys) {
    map.set(`${SOURCE}/${key}`, `${TARGET}/${key}`)
    map.set(`${TARGET}/${key}`, `${TARGET}/${key}`)
  }
  return (url: string) => map.get(url) ?? null
}

describe('rewriteManifestUrls', () => {
  const keys = ['人文/IMG_1.HEIC', '.afilmory/thumbnails/IMG_1.jpg', '人文/IMG_1.mov']

  it('points the original, thumbnail and live photo video at the target storage', () => {
    const source = item({
      video: { type: 'live-photo', s3Key: '人文/IMG_1.mov', videoUrl: `${SOURCE}/人文/IMG_1.mov` },
    })

    const result = rewriteManifestUrls(source, resolverFor(keys))

    expect(result.unresolved).toEqual([])
    expect(result.changed).toBe(true)
    expect(result.item.originalUrl).toBe(`${TARGET}/人文/IMG_1.HEIC`)
    expect(result.item.thumbnailUrl).toBe(`${TARGET}/.afilmory/thumbnails/IMG_1.jpg`)
    expect(result.item.video).toEqual({
      type: 'live-photo',
      s3Key: '人文/IMG_1.mov',
      videoUrl: `${TARGET}/人文/IMG_1.mov`,
    })
    expect(source.originalUrl).toBe(`${SOURCE}/人文/IMG_1.HEIC`)
  })

  it('reports every url it cannot map instead of keeping a dangling source url', () => {
    const result = rewriteManifestUrls(item({ ogImageUrl: `${SOURCE}/og/IMG_1.png` }), resolverFor(['人文/IMG_1.HEIC']))

    expect(result.unresolved).toEqual([`${SOURCE}/.afilmory/thumbnails/IMG_1.jpg`, `${SOURCE}/og/IMG_1.png`])
  })

  it('leaves an already migrated manifest unchanged so a rerun is a no-op', () => {
    const migrated = item({
      originalUrl: `${TARGET}/人文/IMG_1.HEIC`,
      thumbnailUrl: `${TARGET}/.afilmory/thumbnails/IMG_1.jpg`,
      ogImageUrl: null,
      video: { type: 'motion-photo', offset: 10 },
    })

    const result = rewriteManifestUrls(migrated, resolverFor(keys))

    expect(result).toEqual({ item: migrated, changed: false, unresolved: [] })
  })
})

describe('planObjectCopies', () => {
  it('copies objects missing from the target or stored there with another size', () => {
    const plan = planObjectCopies(
      [
        { key: 'a.jpg', size: 10 },
        { key: 'b.jpg', size: 20 },
        { key: 'c.jpg', size: 30 },
        { key: 'dir/', size: 0 },
      ],
      [
        { key: 'a.jpg', size: 10 },
        { key: 'b.jpg', size: 5 },
      ],
      new Set(['a.jpg', 'b.jpg', 'c.jpg']),
    )

    expect(plan.toCopy.map(object => object.key)).toEqual(['b.jpg', 'c.jpg'])
    expect(plan.alreadyPresent.map(object => object.key)).toEqual(['a.jpg'])
    expect(plan.bytesToCopy).toBe(50)
    expect(plan.totalBytes).toBe(60)
  })
})

describe('planObjectCopies only copies what a photo record reaches', () => {
  it('leaves source objects no record points at on the source', () => {
    const plan = planObjectCopies(
      [
        { key: 'a.jpg', size: 10 },
        { key: 'orphan.jpg', size: 20 },
        { key: '.afilmory/thumbnails/deleted-photo.jpg', size: 1 },
      ],
      [],
      new Set(['a.jpg']),
    )

    expect(plan.toCopy.map(object => object.key)).toEqual(['a.jpg'])
    expect(plan.totalBytes).toBe(10)
  })

  it('still copies a record\'s object that a capped source listing did not include', () => {
    const plan = planObjectCopies([{ key: 'a.jpg', size: 10 }], [], new Set(['a.jpg', 'late.jpg']))

    expect(plan.toCopy.map(object => object.key)).toEqual(['a.jpg', 'late.jpg'])
  })
})

describe('collectReachableKeys', () => {
  it('collects the original, the live photo video and every object a manifest url names', () => {
    const urls = new Map([
      [`${SOURCE}/.afilmory/thumbnails/IMG_1.jpg`, '.afilmory/thumbnails/IMG_1.jpg'],
      [`${SOURCE}/IMG_1.jpg`, 'IMG_1.jpg'],
    ])
    const keys = collectReachableKeys(
      [
        {
          storageKey: 'IMG_1.jpg',
          manifest: {
            version: 'v10',
            data: item({
              video: { type: 'live-photo', s3Key: 'IMG_1.mov', videoUrl: `${SOURCE}/IMG_1.mov` },
            }),
          },
        },
      ],
      url => urls.get(url) ?? null,
    )

    expect([...keys].sort()).toEqual(['.afilmory/thumbnails/IMG_1.jpg', 'IMG_1.jpg', 'IMG_1.mov'])
  })
})

describe('parseStorageMigrateManagedCliArgs', () => {
  it('ignores other commands', () => {
    expect(parseStorageMigrateManagedCliArgs(['db:migrate'])).toBeNull()
  })

  it('reads the tenant slug, dry run and concurrency', () => {
    expect(
      parseStorageMigrateManagedCliArgs([
        'storage:migrate-managed',
        '--tenant',
        'innei',
        '--dry-run',
        '--concurrency=8',
      ]),
    ).toEqual({ command: 'storage:migrate-managed', tenantSlug: 'innei', dryRun: true, concurrency: 8 })
  })

  it('requires a tenant slug', () => {
    expect(() => parseStorageMigrateManagedCliArgs(['storage:migrate-managed', '--dry-run'])).toThrow('--tenant')
  })
})

describe('describePlanLossOnProjection', () => {
  it('flags a paid or internal plan written straight onto the tenant with no entitlement behind it', () => {
    expect(describePlanLossOnProjection('friend', [])).toContain('friend')
  })

  it('allows projecting when an entitlement already carries the plan, or the tenant is on free', () => {
    expect(describePlanLossOnProjection('friend', ['friend'])).toBeNull()
    expect(describePlanLossOnProjection('free', [])).toBeNull()
  })
})
