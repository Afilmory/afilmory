import assert from 'node:assert/strict'

import { describe, it } from 'vitest'

import { ImagePrefetchStore } from './image-prefetch-store'

function controllableFetcher() {
  const calls: string[] = []
  const aborted: string[] = []
  const pending = new Map<string, { resolve: (blob: Blob) => void, reject: (error: Error) => void }>()
  const fetchBlob = (url: string, signal: AbortSignal) => {
    calls.push(url)
    return new Promise<Blob>((resolve, reject) => {
      pending.set(url, { resolve, reject })
      signal.addEventListener('abort', () => {
        aborted.push(url)
        reject(new DOMException('aborted', 'AbortError'))
      })
    })
  }
  return { aborted, calls, fetchBlob, pending }
}

const blob = (text: string) => new Blob([text], { type: 'image/jpeg' })

describe('imagePrefetchStore', () => {
  it('hands a finished prefetch to the foreground without downloading again', async () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob)

    const task = store.prefetch('a')
    fetcher.pending.get('a')!.resolve(blob('a'))
    await task.promise

    assert.equal(await (await store.take('a'))!.text(), 'a')
    assert.deepEqual(fetcher.calls, ['a'])
    assert.equal(store.take('a'), null, 'a taken image is not kept twice')
  })

  it('lets the foreground wait for a download already in flight, which a later cancel does not abort', async () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob)

    const task = store.prefetch('a')
    const taken = store.take('a')
    task.cancel()
    fetcher.pending.get('a')!.resolve(blob('a'))

    assert.equal(await (await taken)!.text(), 'a')
    assert.deepEqual(fetcher.aborted, [])
  })

  it('aborts and forgets a prefetch nobody claimed', async () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob)

    const task = store.prefetch('a')
    task.cancel()
    await task.promise.catch(() => {})

    assert.deepEqual(fetcher.aborted, ['a'])
    assert.equal(store.take('a'), null)
  })

  it('reuses one download when the same image is prefetched twice', () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob)

    store.prefetch('a')
    store.prefetch('a')

    assert.deepEqual(fetcher.calls, ['a'])
  })

  it('forgets a failed download so the foreground loads it itself', async () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob)

    const task = store.prefetch('a')
    fetcher.pending.get('a')!.reject(new Error('HTTP 404'))
    await task.promise.catch(() => {})

    assert.equal(store.take('a'), null)
  })

  it('matches a relative prefetch to the absolute URL the viewer loads', async () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob, 4, 'https://gallery.example/')

    const task = store.prefetch('/photos/a.jpg')
    fetcher.pending.get('https://gallery.example/photos/a.jpg')!.resolve(blob('a'))
    await task.promise

    assert.equal(await (await store.take('https://gallery.example/photos/a.jpg'))!.text(), 'a')
  })

  it('keeps only the most recent finished images', async () => {
    const fetcher = controllableFetcher()
    const store = new ImagePrefetchStore(fetcher.fetchBlob, 2)

    for (const url of ['a', 'b', 'c']) {
      const task = store.prefetch(url)
      fetcher.pending.get(url)!.resolve(blob(url))
      await task.promise
    }

    assert.equal(store.take('a'), null)
    assert.ok(store.take('b'))
    assert.ok(store.take('c'))
  })
})
