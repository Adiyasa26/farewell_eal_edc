import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import {
  BOOTSTRAP_CACHE_TTL_MS,
  getCachedBootstrap,
  invalidateBootstrapCache,
  patchBootstrapCache,
} from '../bootstrap-cache'
import { TtlCache } from '../ttl-cache'

interface MockBootstrap {
  envStatus: { isFullyConfigured: boolean }
  user: { userId: string; displayName: string } | null
  activeSession: { id: string; name: string; votingOpen: boolean } | null
}

function makeBootstrap(overrides?: Partial<MockBootstrap>): MockBootstrap {
  return {
    envStatus: { isFullyConfigured: true },
    user: { userId: 'user_1', displayName: 'Alya' },
    activeSession: { id: 'sess_1', name: 'Farewell 2026', votingOpen: true },
    ...overrides,
  }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('TtlCache', () => {
  it('returns hits before expiry and misses after TTL elapses', () => {
    let clock = 1_000
    const cache = new TtlCache<string, string>({
      ttlMs: 60_000,
      maxEntries: 10,
      now: () => clock,
    })

    expect(cache.get('missing')).toBeUndefined()

    cache.set('k1', 'v1')
    expect(cache.get('k1')).toBe('v1')
    expect(cache.size).toBe(1)

    clock += 59_999
    expect(cache.get('k1')).toBe('v1')

    clock += 1
    expect(cache.get('k1')).toBeUndefined()
    expect(cache.size).toBe(0)
  })

  it('prunes expired entries first and evicts the oldest live entry when maxEntries is reached', () => {
    let clock = 0
    const cache = new TtlCache<string, number>({
      ttlMs: 100,
      maxEntries: 3,
      now: () => clock,
    })

    cache.set('a', 1, 50)
    cache.set('b', 2, 200)
    cache.set('c', 3, 200)
    expect(cache.size).toBe(3)

    // At t=60, 'a' is expired; inserting 'd' should prune 'a' without evicting 'b' or 'c'.
    clock = 60
    cache.set('d', 4, 200)
    expect(cache.get('a')).toBeUndefined()
    expect(cache.get('b')).toBe(2)
    expect(cache.get('c')).toBe(3)
    expect(cache.get('d')).toBe(4)
    expect(cache.size).toBe(3)

    // Refresh 'b' so 'c' becomes the oldest live entry.
    cache.set('b', 22, 200)
    cache.set('e', 5, 200)
    expect(cache.get('c')).toBeUndefined()
    expect(cache.get('b')).toBe(22)
    expect(cache.get('d')).toBe(4)
    expect(cache.get('e')).toBe(5)
    expect(cache.size).toBe(3)
  })

  it('supports delete, pruneExpired, clear, and zero/non-positive TTL safely', () => {
    let clock = 10
    const cache = new TtlCache<string, string>({
      ttlMs: 50,
      maxEntries: 5,
      now: () => clock,
    })

    cache.set('short', 'x', 10)
    cache.set('long', 'y', 100)
    cache.set('zero', 'z', 0)
    expect(cache.get('zero')).toBeUndefined()

    clock = 25
    expect(cache.pruneExpired()).toBe(1)
    expect(cache.get('short')).toBeUndefined()
    expect(cache.get('long')).toBe('y')

    expect(cache.delete('long')).toBe(true)
    expect(cache.delete('long')).toBe(false)

    cache.set('k', 'v')
    cache.clear()
    expect(cache.size).toBe(0)
    expect(cache.get('k')).toBeUndefined()
  })
})

describe('bootstrap-cache', () => {
  const globalRecord = globalThis as Record<string, unknown>
  const originalWindow = globalRecord.window

  beforeEach(() => {
    invalidateBootstrapCache()
  })

  afterEach(() => {
    invalidateBootstrapCache()
    if (originalWindow === undefined) {
      delete globalRecord.window
    } else {
      globalRecord.window = originalWindow
    }
  })

  it('bypasses cache completely on SSR (when window is undefined)', async () => {
    delete globalRecord.window
    let calls = 0
    const fetcher = async () => {
      calls += 1
      return makeBootstrap({ activeSession: { id: 's', name: `Call ${calls}`, votingOpen: true } })
    }

    const first = await getCachedBootstrap(fetcher)
    const second = await getCachedBootstrap(fetcher)

    expect(calls).toBe(2)
    expect(first.activeSession?.name).toBe('Call 1')
    expect(second.activeSession?.name).toBe('Call 2')
  })

  it('caches configured signed-in bootstrap on the client until TTL expires', async () => {
    globalRecord.window = {}
    let clock = 10_000
    let calls = 0
    const fetcher = async () => {
      calls += 1
      return makeBootstrap({ activeSession: { id: 's', name: `Fetch ${calls}`, votingOpen: true } })
    }

    const r1 = await getCachedBootstrap(fetcher, () => clock)
    clock += BOOTSTRAP_CACHE_TTL_MS - 1
    const r2 = await getCachedBootstrap(fetcher, () => clock)

    expect(calls).toBe(1)
    expect(r1).toEqual(r2)

    clock += 1
    const r3 = await getCachedBootstrap(fetcher, () => clock)
    expect(calls).toBe(2)
    expect(r3.activeSession?.name).toBe('Fetch 2')
  })

  it('deduplicates concurrent in-flight fetches', async () => {
    globalRecord.window = {}
    let calls = 0
    const deferred = createDeferred<MockBootstrap>()
    const fetcher = () => {
      calls += 1
      return deferred.promise
    }

    const p1 = getCachedBootstrap(fetcher)
    const p2 = getCachedBootstrap(fetcher)
    expect(calls).toBe(1)

    const payload = makeBootstrap()
    deferred.resolve(payload)

    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toBe(payload)
    expect(r2).toBe(payload)
  })

  it('does not cache anonymous or unconfigured responses', async () => {
    globalRecord.window = {}
    let calls = 0

    const anonymous = await getCachedBootstrap(async () => {
      calls += 1
      return makeBootstrap({ user: null })
    })
    expect(anonymous.user).toBeNull()

    const unconfigured = await getCachedBootstrap(async () => {
      calls += 1
      return makeBootstrap({ envStatus: { isFullyConfigured: false } })
    })
    expect(unconfigured.envStatus.isFullyConfigured).toBe(false)

    const signedIn = await getCachedBootstrap(async () => {
      calls += 1
      return makeBootstrap()
    })
    expect(signedIn.user?.userId).toBe('user_1')
    expect(calls).toBe(3)

    // Now that it is signed-in & configured, the next read hits cache.
    await getCachedBootstrap(async () => {
      calls += 1
      return makeBootstrap()
    })
    expect(calls).toBe(3)
  })

  it('prevents stale in-flight fetches from overwriting after invalidateBootstrapCache()', async () => {
    globalRecord.window = {}
    const staleDeferred = createDeferred<MockBootstrap>()
    const freshDeferred = createDeferred<MockBootstrap>()

    const stalePromise = getCachedBootstrap(() => staleDeferred.promise)

    // Invalidate while the first fetch is still in flight.
    invalidateBootstrapCache()

    const freshPromise = getCachedBootstrap(() => freshDeferred.promise)

    // Resolve fresh first, then stale resolves late.
    const freshPayload = makeBootstrap({
      activeSession: { id: 's', name: 'Fresh Session', votingOpen: false },
    })
    freshDeferred.resolve(freshPayload)
    expect(await freshPromise).toBe(freshPayload)

    staleDeferred.resolve(
      makeBootstrap({
        activeSession: { id: 's', name: 'Stale Session', votingOpen: true },
      }),
    )
    await stalePromise

    // Cache must retain the fresh value, not the stale late arrival.
    let extraCalls = 0
    const cached = await getCachedBootstrap(async () => {
      extraCalls += 1
      return makeBootstrap()
    })
    expect(extraCalls).toBe(0)
    expect(cached.activeSession?.name).toBe('Fresh Session')
  })

  it('recovers cleanly when a fetch rejects', async () => {
    globalRecord.window = {}
    let calls = 0

    await expect(
      getCachedBootstrap(async () => {
        calls += 1
        throw new Error('Network down')
      }),
    ).rejects.toThrow('Network down')

    const recovered = await getCachedBootstrap(async () => {
      calls += 1
      return makeBootstrap()
    })
    expect(calls).toBe(2)
    expect(recovered.user?.userId).toBe('user_1')
  })

  it('supports optimistic patchBootstrapCache updates and invalidates if patched to unauthenticated', async () => {
    globalRecord.window = {}
    let clock = 50_000
    let calls = 0

    // No-op when cache is empty.
    patchBootstrapCache<MockBootstrap>((current) => current)

    await getCachedBootstrap(
      async () => {
        calls += 1
        return makeBootstrap()
      },
      () => clock,
    )

    patchBootstrapCache<MockBootstrap>((current) => ({
      ...current,
      activeSession: current.activeSession
        ? { ...current.activeSession, name: 'Optimistic Title', votingOpen: false }
        : null,
    }))

    const patched = await getCachedBootstrap(
      async () => {
        calls += 1
        return makeBootstrap()
      },
      () => clock,
    )
    expect(calls).toBe(1)
    expect(patched.activeSession?.name).toBe('Optimistic Title')
    expect(patched.activeSession?.votingOpen).toBe(false)

    // Patching user to null invalidates cache so next read refetches.
    patchBootstrapCache<MockBootstrap>((current) => ({ ...current, user: null }))
    await getCachedBootstrap(
      async () => {
        calls += 1
        return makeBootstrap()
      },
      () => clock,
    )
    expect(calls).toBe(2)
  })
})
