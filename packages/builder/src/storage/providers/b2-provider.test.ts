import { Buffer } from 'node:buffer'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { B2StorageProvider } from './b2-provider'

/** A B2 stand-in that, like the real service, rejects a second upload on an upload URL still in use. */
function fakeB2() {
  let issued = 0
  const busy = new Set<string>()
  const stored = new Map<string, number>()

  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const headers = new Headers(init?.headers)

    if (url.endsWith('/b2_authorize_account')) {
      return json({
        authorizationToken: 'account-token',
        apiInfo: { storageApi: { apiUrl: 'https://api.b2.test', downloadUrl: 'https://f.b2.test' } },
      })
    }
    if (url.endsWith('/b2_get_upload_url')) {
      issued++
      return json({ uploadUrl: `https://pod.b2.test/upload/${issued}`, authorizationToken: `upload-token-${issued}` })
    }
    if (url.startsWith('https://pod.b2.test/upload/')) {
      const token = headers.get('Authorization')!
      if (busy.has(token)) {
        return json(
          { code: 'auth_token_limit', message: `more than one upload using auth token ${token}`, status: 400 },
          400,
        )
      }
      busy.add(token)
      await new Promise(resolve => setTimeout(resolve, 5))
      busy.delete(token)
      const fileName = decodeURIComponent(headers.get('X-Bz-File-Name')!)
      const size = Number(headers.get('Content-Length'))
      stored.set(fileName, size)
      return json({ fileId: `id-${fileName}`, fileName, contentLength: size })
    }
    throw new Error(`unexpected request ${url}`)
  })

  return { fetchMock, stored, issuedUploadUrls: () => issued }
}

function createProvider() {
  return new B2StorageProvider({
    provider: 'b2',
    applicationKeyId: 'key-id',
    applicationKey: 'key',
    bucketId: 'bucket-id',
    bucketName: 'bucket',
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('b2StorageProvider uploads', () => {
  it('uploads files concurrently without sharing an upload url between them', async () => {
    const b2 = fakeB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()

    // The first upload leaves an upload url behind; the concurrent ones must not all pile onto it.
    await provider.uploadFile('first.jpg', Buffer.from('first'))
    const keys = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg']
    await Promise.all(keys.map(key => provider.uploadFile(key, Buffer.from(key))))

    expect([...b2.stored.keys()].sort()).toEqual(['first.jpg', ...keys].sort())
  })

  it('reuses an idle upload url instead of requesting one per file', async () => {
    const b2 = fakeB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()

    await Promise.all(['a.jpg', 'b.jpg'].map(key => provider.uploadFile(key, Buffer.from(key))))
    for (const key of ['c.jpg', 'd.jpg', 'e.jpg']) {
      await provider.uploadFile(key, Buffer.from(key))
    }

    expect(b2.stored.size).toBe(5)
    expect(b2.issuedUploadUrls()).toBe(2)
  })
})
