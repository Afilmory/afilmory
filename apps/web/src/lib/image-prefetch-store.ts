export type FetchImageBlob = (url: string, signal: AbortSignal) => Promise<Blob>

export interface ImagePrefetchHandle {
  cancel: () => void
  promise: Promise<unknown>
}

interface PrefetchEntry {
  claimed: boolean
  controller: AbortController
  promise: Promise<Blob | null>
}

/**
 * Downloads originals ahead of the viewer and hands them over once, so the foreground load of the
 * same photo neither starts a second download nor waits for one already in flight.
 */
export class ImagePrefetchStore {
  private readonly inFlight = new Map<string, PrefetchEntry>()
  private readonly finished = new Map<string, Blob>()

  constructor(
    private readonly fetchBlob: FetchImageBlob,
    private readonly capacity = 4,
    private readonly baseUrl?: string,
  ) {}

  /** Manifests hold relative URLs while the viewer loads absolute ones; both name the same image. */
  private resolve(url: string): string {
    try {
      return new URL(url, this.baseUrl).href
    }
    catch {
      return url
    }
  }

  prefetch(input: string): ImagePrefetchHandle {
    const url = this.resolve(input)
    if (this.finished.has(url)) {
      return { cancel: () => {}, promise: Promise.resolve() }
    }

    const existing = this.inFlight.get(url)
    const entry = existing ?? this.start(url)
    return {
      cancel: () => {
        if (!entry.claimed && this.inFlight.get(url) === entry) {
          this.inFlight.delete(url)
          entry.controller.abort()
        }
      },
      promise: entry.promise,
    }
  }

  /** The image's bytes if it was prefetched or is being prefetched; null to load it normally. */
  take(input: string): Promise<Blob | null> | null {
    const url = this.resolve(input)
    const blob = this.finished.get(url)
    if (blob) {
      this.finished.delete(url)
      return Promise.resolve(blob)
    }

    const entry = this.inFlight.get(url)
    if (!entry) {
      return null
    }
    entry.claimed = true
    this.inFlight.delete(url)
    return entry.promise
  }

  private start(url: string): PrefetchEntry {
    const controller = new AbortController()
    const entry: PrefetchEntry = {
      claimed: false,
      controller,
      promise: this.fetchBlob(url, controller.signal).then(
        (blob) => {
          if (this.inFlight.get(url) === entry) {
            this.inFlight.delete(url)
            this.remember(url, blob)
          }
          return blob
        },
        () => {
          if (this.inFlight.get(url) === entry) {
            this.inFlight.delete(url)
          }
          return null
        },
      ),
    }
    this.inFlight.set(url, entry)
    return entry
  }

  private remember(url: string, blob: Blob): void {
    this.finished.set(url, blob)
    while (this.finished.size > this.capacity) {
      const oldest = this.finished.keys().next().value
      if (oldest === undefined) {
        break
      }
      this.finished.delete(oldest)
    }
  }
}

const fetchImageBlob: FetchImageBlob = async (url, signal) => {
  const response = await fetch(url, { signal, priority: 'low' } as RequestInit)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`)
  }
  return await response.blob()
}

export const imagePrefetchStore = new ImagePrefetchStore(
  fetchImageBlob,
  4,
  typeof document === 'undefined' ? undefined : document.baseURI,
)
