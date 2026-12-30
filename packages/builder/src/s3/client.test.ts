import { describe, expect, it } from 'vitest'

import { createS3Client } from './client'

const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' }

function objectUrl(endpoint: string | undefined, bucket: string, key = 'a/b.jpg'): string {
  return createS3Client({ provider: 's3', bucket, endpoint, ...credentials }).buildObjectUrl(key)
}

describe('createS3Client object URLs', () => {
  it('uses path-style URLs for a self-hosted endpoint such as MinIO or RustFS', () => {
    expect(objectUrl('https://api.example.org', 'images')).toBe('https://api.example.org/images/a/b.jpg')
    expect(objectUrl('http://10.0.0.33:39000/', 'photos')).toBe('http://10.0.0.33:39000/photos/a/b.jpg')
  })

  it('keeps the bucket when the endpoint host only happens to contain its name', () => {
    expect(objectUrl('https://photos-s3.example.com', 'photos')).toBe('https://photos-s3.example.com/photos/a/b.jpg')
  })

  it('does not add the bucket twice when the endpoint already names it', () => {
    expect(objectUrl('https://photos.s3.example.com', 'photos')).toBe('https://photos.s3.example.com/a/b.jpg')
    expect(objectUrl('https://s3.example.com/photos', 'photos')).toBe('https://s3.example.com/photos/a/b.jpg')
    expect(objectUrl('https://{bucket}.s3.example.com', 'photos')).toBe('https://photos.s3.example.com/a/b.jpg')
  })

  it('uses virtual-hosted AWS URLs without an endpoint', () => {
    expect(objectUrl(undefined, 'photos')).toBe('https://photos.s3.us-east-1.amazonaws.com/a/b.jpg')
  })
})
