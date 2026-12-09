export const BOOTSTRAP_CACHE_TTL_MS = 30_000

export interface CacheableBootstrap {
  envStatus: { isFullyConfigured: boolean }
  user: unknown
}

let cachedValue: unknown = null
let hasCachedValue = false
let expiresAt = 0
let inflightPromise: Promise<unknown> | null = null
let generation = 0

function isCacheable(value: CacheableBootstrap): boolean {
  return Boolean(value.envStatus?.isFullyConfigured && value.user)
}

/**
 * Strictly client-side short-TTL cache for the root bootstrap payload.
 * Never caches during SSR (no cross-request leakage) and never caches
 * anonymous or unconfigured responses (prevents stale logged-out flashes after OAuth).
 */
export function getCachedBootstrap<T extends CacheableBootstrap>(
  fetcher: () => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  if (typeof window === 'undefined') {
    return fetcher()
  }

  if (hasCachedValue && now() < expiresAt) {
    return Promise.resolve(cachedValue as T)
  }

  if (inflightPromise) {
    return inflightPromise as Promise<T>
  }

  const requestGeneration = generation
  const promise = fetcher()
    .then((value) => {
      if (generation === requestGeneration) {
        if (isCacheable(value)) {
          cachedValue = value
          hasCachedValue = true
          expiresAt = now() + BOOTSTRAP_CACHE_TTL_MS
        } else {
          cachedValue = null
          hasCachedValue = false
          expiresAt = 0
        }
      }
      return value
    })
    .finally(() => {
      if (inflightPromise === promise) {
        inflightPromise = null
      }
    })

  inflightPromise = promise
  return promise
}

/** Clears the cached bootstrap and invalidates any stale in-flight fetch. */
export function invalidateBootstrapCache(): void {
  generation += 1
  cachedValue = null
  hasCachedValue = false
  expiresAt = 0
  inflightPromise = null
}

/**
 * Optimistically patches the cached bootstrap value on the client.
 * Bumps generation so older in-flight fetches cannot clobber the patch.
 */
export function patchBootstrapCache<T>(updater: (current: T) => T): void {
  if (typeof window === 'undefined' || !hasCachedValue) {
    return
  }

  const next = updater(cachedValue as T)
  if (
    next &&
    typeof next === 'object' &&
    'envStatus' in next &&
    'user' in next &&
    !isCacheable(next as CacheableBootstrap)
  ) {
    invalidateBootstrapCache()
    return
  }

  generation += 1
  inflightPromise = null
  cachedValue = next
}
