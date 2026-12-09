/**
 * Framework-free building blocks for optimistic UI:
 *
 * - `OptimisticPatchQueue` keeps an ordered list of pending patches that are
 *   folded onto the latest server data. Removing one patch rolls back only
 *   that mutation; every other in-flight patch stays applied.
 * - Patches are retired only once a refresh *requested after* their mutation
 *   succeeded has completed, so the UI never flickers back to stale server
 *   data between "mutation done" and "loader done".
 * - `SerialChannels` runs tasks that share a channel strictly in order and can
 *   coalesce queued "last write wins" tasks (e.g. rapid reorder clicks).
 * - `RefreshScheduler` collapses bursts of refresh requests into at most one
 *   running + one trailing refresh, reporting the generation each run covers.
 *
 * Patches must be idempotent "set" operations (never "toggle"/"increment
 * blindly"): they keep being applied on top of fresh server data until they
 * are retired, and re-applying them must be harmless.
 */

export type Patch<T> = (data: T) => T

export interface OptimisticPatch<T> {
  id: number
  apply: Patch<T>
}

/** Folds patches, in order, onto the server data. */
export function applyOptimisticPatches<T>(base: T, patches: readonly OptimisticPatch<T>[]): T {
  let result = base
  for (const patch of patches) result = patch.apply(result)
  return result
}

interface QueueEntry<T> extends OptimisticPatch<T> {
  /** Refresh generation that must complete before the patch is dropped; null while the mutation is in flight. */
  retireAt: number | null
}

export class OptimisticPatchQueue<T> {
  private entries: QueueEntry<T>[] = []
  private nextId = 1
  private requestedGeneration = 0
  private completedGeneration = 0

  /** Adds a patch at the end of the queue and returns its id. */
  add(apply: Patch<T>): number {
    const id = this.nextId++
    this.entries.push({ id, apply, retireAt: null })
    return id
  }

  /** Rolls back a single patch (e.g. its mutation failed). */
  remove(id: number): boolean {
    const before = this.entries.length
    this.entries = this.entries.filter((entry) => entry.id !== id)
    return this.entries.length !== before
  }

  /** Reserves the generation number for a refresh that is about to be requested. */
  nextRefreshGeneration(): number {
    this.requestedGeneration += 1
    return this.requestedGeneration
  }

  /**
   * Marks a patch's mutation as succeeded. It keeps applying until a refresh
   * of `generation` (or later) completes. Returns true if it was retired now.
   */
  settle(id: number, generation: number): boolean {
    const entry = this.entries.find((item) => item.id === id)
    if (!entry) return false
    entry.retireAt = generation
    if (generation <= this.completedGeneration) {
      this.remove(id)
      return true
    }
    return false
  }

  /** Records a finished refresh and retires every patch it covers. Returns the retired ids. */
  completeRefresh(generation: number): number[] {
    if (generation > this.completedGeneration) this.completedGeneration = generation
    const retired: number[] = []
    this.entries = this.entries.filter((entry) => {
      if (entry.retireAt !== null && entry.retireAt <= this.completedGeneration) {
        retired.push(entry.id)
        return false
      }
      return true
    })
    return retired
  }

  apply(base: T): T {
    return applyOptimisticPatches(base, this.entries)
  }

  has(id: number): boolean {
    return this.entries.some((entry) => entry.id === id)
  }

  get size(): number {
    return this.entries.length
  }

  get ids(): number[] {
    return this.entries.map((entry) => entry.id)
  }
}

interface ChannelWaiter {
  resolve: (value: unknown) => void
  reject: (error: unknown) => void
}

interface ChannelTask {
  run: () => Promise<unknown>
  coalesce: boolean
  waiters: ChannelWaiter[]
}

/**
 * Per-key FIFO task runner. Tasks on the same channel never overlap, so a
 * newer request can never be overtaken by an older one. With `coalesce`,
 * a queued (not yet started) coalescible task is replaced by the newer one,
 * and both callers share the newer task's outcome.
 */
export class SerialChannels {
  private channels = new Map<string, { running: boolean; queue: ChannelTask[] }>()

  run<R>(key: string, task: () => Promise<R>, options: { coalesce?: boolean } = {}): Promise<R> {
    const coalesce = options.coalesce === true
    let channel = this.channels.get(key)
    if (!channel) {
      channel = { running: false, queue: [] }
      this.channels.set(key, channel)
    }

    const promise = new Promise<R>((resolve, reject) => {
      const waiter: ChannelWaiter = { resolve: resolve as (value: unknown) => void, reject }
      const last = channel.queue.at(-1)
      if (coalesce && last && last.coalesce) {
        last.run = task
        last.waiters.push(waiter)
      } else {
        channel.queue.push({ run: task, coalesce, waiters: [waiter] })
      }
    })

    if (!channel.running) void this.drain(key)
    return promise
  }

  /** Number of queued (not started) tasks for a channel. */
  queued(key: string): number {
    return this.channels.get(key)?.queue.length ?? 0
  }

  isRunning(key: string): boolean {
    return this.channels.get(key)?.running === true
  }

  private async drain(key: string): Promise<void> {
    const channel = this.channels.get(key)
    if (!channel || channel.running) return
    channel.running = true
    try {
      while (channel.queue.length > 0) {
        const task = channel.queue.shift()!
        try {
          const value = await task.run()
          for (const waiter of task.waiters) waiter.resolve(value)
        } catch (error) {
          for (const waiter of task.waiters) waiter.reject(error)
        }
      }
    } finally {
      channel.running = false
      if (channel.queue.length === 0) this.channels.delete(key)
    }
  }
}

/**
 * Coalesces refresh requests: while one refresh runs, further requests are
 * folded into a single trailing refresh. `request` returns the generation the
 * caller must wait for; `onComplete` fires with each finished generation.
 */
export class RefreshScheduler<Scope> {
  private running = false
  private latestRequested = 0
  private latestStarted = 0
  private pendingScope: Scope | null = null

  constructor(
    private readonly options: {
      /** Performs one refresh for the merged scope. Errors are swallowed. */
      refresh: (scope: Scope) => Promise<unknown>
      /** Combines two pending scopes (e.g. "admin only" + "everything" = "everything"). */
      merge: (a: Scope, b: Scope) => Scope
      onComplete: (generation: number) => void
      onIdleChange?: (busy: boolean) => void
    },
  ) {}

  request(scope: Scope, generation: number): void {
    if (generation > this.latestRequested) this.latestRequested = generation
    this.pendingScope = this.pendingScope === null ? scope : this.options.merge(this.pendingScope, scope)
    if (!this.running) void this.pump()
  }

  get isRunning(): boolean {
    return this.running
  }

  private async pump(): Promise<void> {
    this.running = true
    this.options.onIdleChange?.(true)
    try {
      while (this.pendingScope !== null && this.latestRequested > this.latestStarted) {
        const generation = this.latestRequested
        const scope = this.pendingScope
        this.pendingScope = null
        this.latestStarted = generation
        try {
          await this.options.refresh(scope)
        } catch {
          // A failed refresh still ends the wait; the next refresh brings fresh data.
        }
        this.options.onComplete(generation)
      }
    } finally {
      this.pendingScope = null
      this.running = false
      this.options.onIdleChange?.(false)
    }
  }
}
