import { describe, expect, it, vi } from 'vitest'

import { S3StorageProvider } from './s3-provider'

/** An S3 bucket that pages ListObjectsV2 results the way S3 does. */
function fakeS3(initialKeys: string[]) {
  const keys = new Set(initialKeys)
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url)
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET')
    if (method === 'GET' && url.searchParams.get('list-type') === '2') {
      const prefix = url.searchParams.get('prefix') ?? ''
      const maxKeys = Number(url.searchParams.get('max-keys') ?? 1000)
      const start = Number(url.searchParams.get('continuation-token') ?? 0)
      const matching = [...keys].sort().filter(key => key.startsWith(prefix))
      const page = matching.slice(start, start + maxKeys)
      const truncated = start + page.length < matching.length
      const contents = page.map(key => `<Contents><Key>${key}</Key><Size>1</Size></Contents>`).join('')
      const token = truncated ? `<NextContinuationToken>${start + page.length}</NextContinuationToken>` : ''
      return new Response(
        `<?xml version="1.0"?><ListBucketResult><IsTruncated>${truncated}</IsTruncated>${token}${contents}</ListBucketResult>`,
        { status: 200 },
      )
    }
    if (method === 'DELETE') {
      keys.delete(decodeURIComponent(url.pathname.replace(/^\/bucket\//, '')))
      return new Response(null, { status: 204 })
    }
    throw new Error(`unexpected request ${method} ${url}`)
  })
  return { fetchMock, keys }
}

describe('s3StorageProvider deleteFolder', () => {
  it('deletes everything under the prefix even when listings are capped by maxFileLimit', async () => {
    const tenantKeys = Array.from({ length: 5 }, (_, index) => `tenant-1/photo-${index}.jpg`)
    const s3 = fakeS3([...tenantKeys, 'tenant-10/keep.jpg'])
    vi.stubGlobal('fetch', s3.fetchMock)
    const provider = new S3StorageProvider({
      provider: 's3',
      bucket: 'bucket',
      endpoint: 'https://s3.example.com',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      region: 'us-east-1',
      prefix: 'tenant-1',
      maxFileLimit: 2,
    })

    await provider.deleteFolder('')

    expect([...s3.keys]).toEqual(['tenant-10/keep.jpg'])
    vi.unstubAllGlobals()
  })
})
