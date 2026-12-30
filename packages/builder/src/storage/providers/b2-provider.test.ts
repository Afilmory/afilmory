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

type FakeVersion = {
  fileId: string
  fileName: string
  action: 'upload' | 'hide'
  contentLength: number
  uploadTimestamp: number
}

/**
 * A B2 bucket that keeps every version of a key, as a bucket with the default lifecycle
 * ("keep all versions") does: re-uploading a key adds a version, deleting a version uncovers the
 * one before it.
 */
function versionedB2() {
  let sequence = 0
  const versions: FakeVersion[] = []
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
  const byNameThenNewest = (a: FakeVersion, b: FakeVersion) =>
    a.fileName === b.fileName ? b.uploadTimestamp - a.uploadTimestamp : a.fileName < b.fileName ? -1 : 1

  const addVersion = (fileName: string, contentLength: number, action: FakeVersion['action'] = 'upload') => {
    sequence++
    const version = { fileId: `id-${sequence}`, fileName, action, contentLength, uploadTimestamp: sequence }
    versions.push(version)
    return version
  }

  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    const headers = new Headers(init?.headers)
    const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : {}

    if (url.endsWith('/b2_authorize_account')) {
      return json({
        authorizationToken: 'account-token',
        apiInfo: { storageApi: { apiUrl: 'https://api.b2.test', downloadUrl: 'https://f.b2.test' } },
      })
    }
    if (url.endsWith('/b2_get_upload_url')) {
      return json({ uploadUrl: 'https://pod.b2.test/upload', authorizationToken: 'upload-token' })
    }
    if (url === 'https://pod.b2.test/upload') {
      const fileName = decodeURIComponent(headers.get('X-Bz-File-Name')!)
      const version = addVersion(fileName, Number(headers.get('Content-Length')))
      return json(version)
    }
    if (url.endsWith('/b2_list_file_names')) {
      const prefix: string = body.prefix ?? ''
      const start: string = body.startFileName ?? ''
      const latest = new Map<string, FakeVersion>()
      for (const version of [...versions].sort(byNameThenNewest)) {
        if (!latest.has(version.fileName)) {
          latest.set(version.fileName, version)
        }
      }
      const visible = [...latest.values()].filter(
        version => version.action === 'upload' && version.fileName.startsWith(prefix) && version.fileName >= start,
      )
      const page = visible.slice(0, body.maxFileCount ?? 1000)
      const next = visible[page.length]
      return json({ files: page, nextFileName: next ? next.fileName : null })
    }
    if (url.endsWith('/b2_list_file_versions')) {
      const prefix: string = body.prefix ?? ''
      const sorted = [...versions].sort(byNameThenNewest).filter(version => version.fileName.startsWith(prefix))
      let startIndex = 0
      if (body.startFileName) {
        startIndex = sorted.findIndex(version =>
          body.startFileId
            ? version.fileName === body.startFileName && version.fileId === body.startFileId
            : version.fileName >= body.startFileName)
        if (startIndex < 0) {
          startIndex = sorted.length
        }
      }
      const maxFileCount = body.maxFileCount ?? 1000
      const page = sorted.slice(startIndex, startIndex + maxFileCount)
      const next = sorted[startIndex + page.length]
      return json({ files: page, nextFileName: next?.fileName ?? null, nextFileId: next?.fileId ?? null })
    }
    if (url.endsWith('/b2_delete_file_version')) {
      const index = versions.findIndex(
        version => version.fileId === body.fileId && version.fileName === body.fileName,
      )
      if (index < 0) {
        return json({ code: 'file_not_present', message: 'File not present', status: 400 }, 400)
      }
      versions.splice(index, 1)
      return json({ fileId: body.fileId, fileName: body.fileName })
    }
    if (url.endsWith('/b2_copy_file')) {
      const source = versions.find(version => version.fileId === body.sourceFileId)
      if (!source) {
        return json({ code: 'not_found', status: 404 }, 404)
      }
      return json({ ...addVersion(body.fileName, source.contentLength), bucketId: 'bucket-id' })
    }
    throw new Error(`unexpected request ${url}`)
  })

  return {
    fetchMock,
    addVersion,
    versionsOf: (fileName: string) => versions.filter(version => version.fileName === fileName),
    names: () => [...new Set(versions.map(version => version.fileName))].sort(),
  }
}

describe('b2StorageProvider exists', () => {
  it('tells a missing key from a present one without downloading it', async () => {
    const b2 = versionedB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()
    b2.addVersion('a.jpg', 1)

    expect(await provider.exists('a.jpg')).toBe(true)
    expect(await provider.exists('b.jpg')).toBe(false)
  })

  it('throws instead of reporting a key missing when B2 fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"code":"service_unavailable"}', { status: 503 })),
    )
    const provider = createProvider()

    await expect(provider.exists('a.jpg')).rejects.toThrow()
  })
})

describe('b2StorageProvider deletes every version', () => {
  it('deletes all versions of a key that was written more than once', async () => {
    const b2 = versionedB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()

    await provider.uploadFile('.afilmory/thumbnails/p1.jpg', Buffer.from('v1'))
    await provider.uploadFile('.afilmory/thumbnails/p1.jpg', Buffer.from('v2-longer'))
    await provider.uploadFile('.afilmory/thumbnails/p1.jpg.keep', Buffer.from('other'))

    await provider.deleteFile('.afilmory/thumbnails/p1.jpg')

    expect(b2.versionsOf('.afilmory/thumbnails/p1.jpg')).toEqual([])
    expect(await provider.listAllFiles()).toEqual([
      expect.objectContaining({ key: '.afilmory/thumbnails/p1.jpg.keep' }),
    ])
  })

  it('deletes a key whose newest version is a hide marker', async () => {
    const b2 = versionedB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()

    b2.addVersion('photo.jpg', 10)
    b2.addVersion('photo.jpg', 0, 'hide')

    await provider.deleteFile('photo.jpg')

    expect(b2.versionsOf('photo.jpg')).toEqual([])
  })

  it('copies a file and keeps the source', async () => {
    const b2 = versionedB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()
    await provider.uploadFile('a/photo.jpg', Buffer.from('v1'))

    await provider.copyFile('a/photo.jpg', 'b/photo.jpg')

    expect(b2.names()).toEqual(['a/photo.jpg', 'b/photo.jpg'])
  })

  it('moves a file without leaving older versions at the source key', async () => {
    const b2 = versionedB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = createProvider()

    await provider.uploadFile('a/photo.jpg', Buffer.from('v1'))
    await provider.uploadFile('a/photo.jpg', Buffer.from('v2'))

    await provider.moveFile('a/photo.jpg', 'b/photo.jpg')

    expect(b2.versionsOf('a/photo.jpg')).toEqual([])
    expect(b2.versionsOf('b/photo.jpg')).toHaveLength(1)
  })

  it('purges every version under a folder, ignoring maxFileLimit and excludeRegex, and nothing beside it', async () => {
    const b2 = versionedB2()
    vi.stubGlobal('fetch', b2.fetchMock)
    const provider = new B2StorageProvider({
      provider: 'b2',
      applicationKeyId: 'key-id',
      applicationKey: 'key',
      bucketId: 'bucket-id',
      bucketName: 'bucket',
      prefix: 'tenant-1',
      maxFileLimit: 1,
      excludeRegex: '\\.mov$',
    })

    for (const key of ['tenant-1/a.jpg', 'tenant-1/a.jpg', 'tenant-1/a.mov', 'tenant-1/.afilmory/thumbnails/a.jpg']) {
      b2.addVersion(key, 5)
    }
    b2.addVersion('tenant-1/b.jpg', 5)
    b2.addVersion('tenant-1/b.jpg', 0, 'hide')
    b2.addVersion('tenant-10/keep.jpg', 5)

    await provider.deleteFolder('')

    expect(b2.names()).toEqual(['tenant-10/keep.jpg'])
  })
})
