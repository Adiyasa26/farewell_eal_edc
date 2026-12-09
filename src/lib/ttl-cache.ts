export interface TtlCacheOptions {
  ttlMs: number
  maxEntries: number
  now?: () => number
}

interface CacheEntry<V> {
  value: V
  expiresAt: number
}

/**
 * Bounded, insertion-ordered TTL cache.
 * Expired entries are evicted lazily on read and eagerly when capacity is reached.
 */
export class TtlCache<K, V> {
  private readonly entries = new Map<K, CacheEntry<V>>()
  private readonly ttlMs: number
  private readonly maxEntries: number
  private readonly now: () => number

  constructor(options: TtlCacheOptions) {
    this.ttlMs = Math.max(0, options.ttlMs)
    this.maxEntries = Math.max(0, Math.floor(options.maxEntries))
    this.now = options.now ?? Date.now
  }

  get size(): number {
    return this.entries.size
  }

  get(key: K): V | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined

    if (this.now() >= entry.expiresAt) {
      this.entries.delete(key)
      return undefined
    }

    return entry.value
  }

  set(key: K, value: V, ttlMs: number = this.ttlMs): void {
    if (this.maxEntries === 0 || ttlMs <= 0) {
      this.entries.delete(key)
      return
    }

    if (this.entries.has(key)) {
      this.entries.delete(key)
    } else if (this.entries.size >= this.maxEntries) {
      this.pruneExpired()
      while (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value
        if (oldestKey === undefined) break
        this.entries.delete(oldestKey)
      }
    }

    this.entries.set(key, {
      value,
      expiresAt: this.now() + ttlMs,
    })
  }

  delete(key: K): boolean {
    return this.entries.delete(key)
  }

  pruneExpired(): number {
    const currentTime = this.now()
    let removed = 0
    for (const [key, entry] of this.entries) {
      if (currentTime >= entry.expiresAt) {
        this.entries.delete(key)
        removed += 1
      }
    }
    return removed
  }

  clear(): void {
    this.entries.clear()
  }
}
