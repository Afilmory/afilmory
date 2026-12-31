import { sql } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'

import { ListAllCommentsQuerySchema } from './comment.dto'
import { adminCommentListOrder, adminCommentListWhere, toCommentPhotoPreview } from './comment-admin-list'

const dialect = new PgDialect()

function render(input: Parameters<typeof adminCommentListWhere>[0]) {
  return dialect.sqlToQuery(adminCommentListWhere(input))
}

describe('admin comment list query', () => {
  it('orders newest first, breaking ties by id', () => {
    const { sql: order } = dialect.sqlToQuery(sql.join(adminCommentListOrder(), sql`, `))
    expect(order).toBe('"comment"."created_at" desc, "comment"."id" desc')
  })

  it('keeps only comments created after since', () => {
    const query = render({ tenantId: 't1', since: '2026-12-01T00:00:00.000Z' })
    expect(query.sql).toContain('"comment"."created_at" > $')
    expect(query.params).toContain('2026-12-01T00:00:00.000Z')
    expect(query.params).toContain('t1')
    expect(query.sql).toContain('"comment"."deleted_at" is null')
  })

  it('pages towards older comments from the cursor anchor', () => {
    const query = render({ tenantId: 't1', anchor: { id: 'c9', createdAt: '2026-12-02T00:00:00.000Z' } })
    expect(query.sql).toContain('"comment"."created_at" < $')
    expect(query.sql).toContain('"comment"."id" < $')
    expect(query.sql).not.toContain('"comment"."created_at" > $')
  })

  it('accepts an ISO since and rejects anything else', () => {
    expect(ListAllCommentsQuerySchema.parse({ since: '2026-12-01T08:00:00+08:00' }).since).toBe(
      '2026-12-01T08:00:00+08:00',
    )
    expect(ListAllCommentsQuerySchema.safeParse({ since: 'yesterday' }).success).toBe(false)
  })
})

describe('toCommentPhotoPreview', () => {
  it('reads title and thumbnail from the manifest', () => {
    const preview = toCommentPhotoPreview('p1', {
      version: 'v10',
      data: { title: ' Dusk ', thumbnailUrl: '/thumbnails/p1.jpg' },
    } as never)
    expect(preview).toEqual({ title: 'Dusk', thumbnailUrl: '/thumbnails/p1.jpg' })
  })

  it('falls back to the photo id when the photo has no title or is gone', () => {
    expect(toCommentPhotoPreview('p1', { version: 'v10', data: { title: '' } } as never)).toEqual({
      title: 'p1',
      thumbnailUrl: null,
    })
    expect(toCommentPhotoPreview('p2', null)).toEqual({ title: 'p2', thumbnailUrl: null })
  })
})
