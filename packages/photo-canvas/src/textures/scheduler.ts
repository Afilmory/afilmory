import { textureBytes } from './tiers'

export interface WantedTexture {
  id: string
  tier: number
  distance: number
}

export interface TextureSchedulerOptions<T> {
  load: (id: string, tier: number, signal: AbortSignal) => Promise<T>
  onLoaded: (id: string, tier: number, value: T) => void
  onEvict: (id: string) => void
  concurrency?: number
  budgetBytes: number
  /** First retry delay after a failed load; doubles per consecutive failure. */
  retryBaseMs?: number
  /** Upper bound of the retry delay. Failed photos are retried forever while wanted. */
  retryMaxMs?: number
}

interface LoadedEntry {
  tier: number
  lastWanted: number
}

interface FlightEntry {
  tier: number
  controller: AbortController
  /** Tick it was last wanted; older than the current tick means it left the view. */
  lastWanted: number
}

interface FailureEntry {
  count: number
  retryAt: number
}

const DEFAULT_CONCURRENCY = 6
const DEFAULT_RETRY_BASE_MS = 1000
const DEFAULT_RETRY_MAX_MS = 30_000

/**
 * Decides which thumbnails to load, in which order, and which to drop.
 *
 * Every tier of a photo decodes the same source file, so a started download is
 * never thrown away just because the wanted tier changed: it lands at the tier
 * it started with and the upgrade is queued after it (the bytes come from the
 * HTTP cache). A download whose photo left the view keeps running until a
 * wanted photo needs its slot, so panning back and forth on a slow network
 * does not restart the same bytes over and over.
 */
export class TextureScheduler<T> {
  private readonly loaded = new Map<string, LoadedEntry>()
  private readonly flights = new Map<string, FlightEntry>()
  private readonly failures = new Map<string, FailureEntry>()
  private wanted = new Map<string, WantedTexture>()
  private moving = false
  private tick = 0
  private bytes = 0
  private disposed = false
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private retryTimerAt = Infinity

  constructor(private readonly options: TextureSchedulerOptions<T>) {}

  update(wanted: WantedTexture[], moving: boolean) {
    this.tick += 1
    this.moving = moving
    this.wanted = new Map()
    for (const item of wanted) {
      if (item.tier > 0) {
        this.wanted.set(item.id, item)
      }
    }
    for (const id of this.wanted.keys()) {
      const entry = this.loaded.get(id)
      if (entry) {
        entry.lastWanted = this.tick
      }
      const flight = this.flights.get(id)
      if (flight) {
        flight.lastWanted = this.tick
      }
    }
    this.pump()
    this.evict()
  }

  has(id: string) {
    return this.loaded.get(id)?.tier ?? 0
  }

  /** Drop every backoff and retry now, e.g. when the browser comes back online. */
  retryFailed() {
    this.failures.clear()
    this.clearRetryTimer()
    this.pump()
  }

  dispose() {
    this.disposed = true
    this.clearRetryTimer()
    for (const flight of this.flights.values()) {
      flight.controller.abort()
    }
    this.flights.clear()
    this.wanted.clear()
  }

  private pump() {
    if (this.moving || this.disposed) {
      return
    }
    const limit = this.options.concurrency ?? DEFAULT_CONCURRENCY
    const now = Date.now()
    let nextRetryAt = Infinity
    const queue: WantedTexture[] = []
    for (const item of this.wanted.values()) {
      if (this.flights.has(item.id) || this.has(item.id) >= item.tier) {
        continue
      }
      const failure = this.failures.get(item.id)
      if (failure && failure.retryAt > now) {
        nextRetryAt = Math.min(nextRetryAt, failure.retryAt)
        continue
      }
      queue.push(item)
    }
    queue.sort((a, b) => a.distance - b.distance)

    for (const item of queue) {
      if (this.flights.size >= limit && !this.preemptOrphan()) {
        break
      }
      this.start(item)
    }
    this.armRetryTimer(nextRetryAt)
  }

  /** Abort the in-flight load that left the view longest ago, freeing its slot. */
  private preemptOrphan() {
    let orphanId: string | null = null
    let oldest = Infinity
    for (const [id, flight] of this.flights) {
      if (flight.lastWanted < this.tick && flight.lastWanted < oldest) {
        orphanId = id
        oldest = flight.lastWanted
      }
    }
    if (orphanId === null) {
      return false
    }
    this.flights.get(orphanId)!.controller.abort()
    this.flights.delete(orphanId)
    return true
  }

  private start(item: WantedTexture) {
    const controller = new AbortController()
    this.flights.set(item.id, { tier: item.tier, controller, lastWanted: this.tick })
    const isCurrent = () => this.flights.get(item.id)?.controller === controller
    this.options.load(item.id, item.tier, controller.signal).then(
      (value) => {
        if (!isCurrent()) {
          return
        }
        const flight = this.flights.get(item.id)!
        this.flights.delete(item.id)
        this.failures.delete(item.id)
        if (this.has(item.id) >= item.tier) {
          return
        }
        this.bytes += textureBytes(item.tier) - textureBytes(this.has(item.id))
        this.loaded.set(item.id, { tier: item.tier, lastWanted: flight.lastWanted })
        this.options.onLoaded(item.id, item.tier, value)
        this.pump()
        this.evict()
      },
      () => {
        if (!isCurrent()) {
          return
        }
        this.flights.delete(item.id)
        const count = (this.failures.get(item.id)?.count ?? 0) + 1
        const base = this.options.retryBaseMs ?? DEFAULT_RETRY_BASE_MS
        const max = this.options.retryMaxMs ?? DEFAULT_RETRY_MAX_MS
        const delay = Math.min(max, base * 2 ** (count - 1))
        this.failures.set(item.id, { count, retryAt: Date.now() + delay })
        this.pump()
      },
    )
  }

  /** pump() hands in the earliest retry among wanted photos; one timer covers them all. */
  private armRetryTimer(at: number) {
    if (at === this.retryTimerAt) {
      return
    }
    this.clearRetryTimer()
    if (at === Infinity) {
      return
    }
    this.retryTimerAt = at
    this.retryTimer = setTimeout(
      () => {
        this.retryTimer = undefined
        this.retryTimerAt = Infinity
        this.pump()
      },
      Math.max(0, at - Date.now()),
    )
  }

  private clearRetryTimer() {
    if (this.retryTimer !== undefined) {
      clearTimeout(this.retryTimer)
    }
    this.retryTimer = undefined
    this.retryTimerAt = Infinity
  }

  private evict() {
    while (this.bytes > this.options.budgetBytes) {
      let oldestId: string | null = null
      let oldestTick = Infinity
      for (const [id, entry] of this.loaded) {
        if (!this.wanted.has(id) && entry.lastWanted < oldestTick) {
          oldestId = id
          oldestTick = entry.lastWanted
        }
      }
      if (oldestId === null) {
        return
      }
      this.bytes -= textureBytes(this.loaded.get(oldestId)!.tier)
      this.loaded.delete(oldestId)
      this.options.onEvict(oldestId)
    }
  }
}
