import { authUsers, tenants } from '@afilmory/db'
import { CommentCreatedEvent } from '@core/modules/content/comment/events/comment-created.event'
import { describe, expect, it, vi } from 'vitest'

import { buildTenantPhotoUrl } from '../tenant-photo-url'
import { CommentNotificationListener } from './comment-notification.listener'

describe('buildTenantPhotoUrl', () => {
  it('links to the photo on the workspace host', () => {
    expect(buildTenantPhotoUrl({ slug: 'alice', baseDomain: 'afilmory.art', photoId: 'p1' })).toBe(
      'https://alice.afilmory.art/photos/p1',
    )
  })

  it('falls back to the base domain when the workspace has no slug', () => {
    expect(buildTenantPhotoUrl({ slug: null, baseDomain: 'afilmory.art', photoId: 'p 1' })).toBe(
      'https://afilmory.art/photos/p%201',
    )
  })
})

describe('commentNotificationListener', () => {
  it('sends the workspace admin a link on the tenant host', async () => {
    const db = {
      select: () => ({
        from: (table: unknown) => {
          if (table === tenants) {
            return { where: () => ({ limit: async () => [{ slug: 'alice' }] }) }
          }
          if (table === authUsers) {
            return {
              where: () => ({ limit: async () => [{ id: 'commenter', name: 'Bob' }] }),
              innerJoin: () => ({ where: async () => [{ id: 'owner', name: 'Alice', email: 'alice@example.com' }] }),
            }
          }
          throw new Error('unexpected table')
        },
      }),
    }
    const mailService = { sendTemplate: vi.fn(async () => {}) }
    const systemSettings = { getSettings: vi.fn(async () => ({ baseDomain: 'afilmory.art' })) }
    const listener = new CommentNotificationListener(
      { get: () => db } as never,
      mailService as never,
      systemSettings as never,
    )

    await listener.handleCommentCreated(
      new CommentCreatedEvent('c1', 'tenant-1', 'p1', 'commenter', null, 'Nice', '2026-12-31T00:00:00.000Z'),
    )

    expect(mailService.sendTemplate).toHaveBeenCalledTimes(1)
    expect(mailService.sendTemplate).toHaveBeenCalledWith(
      'alice@example.com',
      expect.any(String),
      expect.any(String),
      expect.objectContaining({ photoUrl: 'https://alice.afilmory.art/photos/p1' }),
    )
  })
})
