import { CURRENT_MANIFEST_VERSION } from '@afilmory/builder'
import { describe, expect, it, vi } from 'vitest'

import { ManifestService } from './manifest.service'

vi.mock('@core/modules/platform/tenant/tenant.context', () => ({
  requireTenantContext: () => ({ tenant: { id: 'tenant-1' } }),
}))

const CURRENT = { version: CURRENT_MANIFEST_VERSION }

function manifestOf(id: string, dateTaken: string) {
  return { ...CURRENT, data: { id, dateTaken, format: 'jpg', tags: [], exif: null, lastModified: null } }
}

function createService(photos: Array<{ id: string, dateTaken: string }>) {
  const projections: Array<Record<string, unknown>> = []
  const db = {
    select: (projection: Record<string, unknown>) => {
      projections.push(projection)
      const rows
        = 'manifest' in projection
          ? photos.map(p => ({ id: `row-${p.id}`, manifest: manifestOf(p.id, p.dateTaken) }))
          : photos.map(p => ({
              id: p.id,
              fields: { tags: [], dateTaken: p.dateTaken, lastModified: null, exif: null },
            }))
      return { from: () => ({ where: async () => rows }) }
    },
  }
  const service = new ManifestService({ get: () => db } as never, {} as never)
  return { projections, service }
}

describe('manifestService#searchPhotos', () => {
  it('pages over the light search fields and loads full data only for the page', async () => {
    const { projections, service } = createService([
      { id: 'old', dateTaken: '2025-01-01T00:00:00.000Z' },
      { id: 'new', dateTaken: '2026-01-01T00:00:00.000Z' },
    ])

    const result = await service.searchPhotos({ limit: 1 })

    expect(result.total).toBe(2)
    expect(result.data.map(photo => photo.id)).toEqual(['new'])
    expect(projections[0]).not.toHaveProperty('manifest')
  })
})
