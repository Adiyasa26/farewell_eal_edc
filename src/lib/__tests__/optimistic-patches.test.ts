import { describe, expect, it } from 'bun:test'
import { moveItem } from '../session-access'
import {
  applyOptimisticPatches,
  OptimisticPatchQueue,
  RefreshScheduler,
  SerialChannels,
} from '../optimistic-patches'

interface Doc {
  items: string[]
  flags: Record<string, boolean>
}

const base = (): Doc => ({ items: ['a', 'b', 'c', 'd'], flags: { a: false, b: false } })
const setFlag = (key: string, value: boolean) => (doc: Doc): Doc => ({ ...doc, flags: { ...doc.flags, [key]: value } })
const setOrder = (items: string[]) => (doc: Doc): Doc => ({ ...doc, items })
const append = (item: string) => (doc: Doc): Doc => (doc.items.includes(item) ? doc : { ...doc, items: [...doc.items, item] })

type Deferred<T = void> = { promise: Promise<T>; resolve: (value: T) => void; reject: (error: unknown) => void }

function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('applyOptimisticPatches', () => {
  it('folds patches sequentially in insertion order', () => {
    const result = applyOptimisticPatches(base(), [
      { id: 1, apply: setFlag('a', true) },
      { id: 2, apply: setOrder(['d', 'c', 'b', 'a']) },
      { id: 3, apply: setFlag('a', false) },
      { id: 4, apply: append('e') },
    ])
    expect(result.flags.a).toBe(false)
    expect(result.items).toEqual(['d', 'c', 'b', 'a', 'e'])
  })

  it('returns the base untouched when there are no patches', () => {
    const doc = base()
    expect(applyOptimisticPatches(doc, [])).toBe(doc)
  })
})

describe('OptimisticPatchQueue', () => {
  it('composes several pending patches over the server data', () => {
    const queue = new OptimisticPatchQueue<Doc>()
    queue.add(setFlag('a', true))
    queue.add(setFlag('b', true))
    queue.add(append('e'))
    const view = queue.apply(base())
    expect(view.flags).toEqual({ a: true, b: true })
    expect(view.items.at(-1)).toBe('e')
    expect(queue.size).toBe(3)
  })

  it('rolls back only a failed middle patch and keeps the others applied', () => {
    const queue = new OptimisticPatchQueue<Doc>()
    const first = queue.add(setFlag('a', true))
    const middle = queue.add(append('e'))
    const last = queue.add(setFlag('b', true))

    expect(queue.remove(middle)).toBe(true)
    const view = queue.apply(base())
    expect(view.items).toEqual(['a', 'b', 'c', 'd'])
    expect(view.flags).toEqual({ a: true, b: true })
    expect(queue.ids).toEqual([first, last])
    expect(queue.remove(middle)).toBe(false)
  })

  it('keeps a settled patch until the refresh requested for it completes (no flicker)', () => {
    const queue = new OptimisticPatchQueue<Doc>()
    const stale = base()
    const id = queue.add(setFlag('a', true))

    // A refresh that was already running when the mutation finished must not retire the patch.
    const olderRefresh = queue.nextRefreshGeneration()
    const ownRefresh = queue.nextRefreshGeneration()
    queue.settle(id, ownRefresh)

    expect(queue.completeRefresh(olderRefresh)).toEqual([])
    // The older loader returned stale data; the patch still covers it.
    expect(queue.apply(stale).flags.a).toBe(true)

    // The refresh covering this mutation lands with fresh data: retire the patch.
    expect(queue.completeRefresh(ownRefresh)).toEqual([id])
    const fresh = setFlag('a', true)(stale)
    expect(queue.apply(fresh)).toBe(fresh)
    expect(queue.size).toBe(0)
  })

  it('never retires patches whose mutation is still in flight', () => {
    const queue = new OptimisticPatchQueue<Doc>()
    const settled = queue.add(setFlag('a', true))
    const inflight = queue.add(setFlag('b', true))
    const generation = queue.nextRefreshGeneration()
    queue.settle(settled, generation)

    expect(queue.completeRefresh(generation)).toEqual([settled])
    expect(queue.has(inflight)).toBe(true)
    expect(queue.apply(base()).flags.b).toBe(true)
  })

  it('retires immediately when settled against an already completed generation', () => {
    const queue = new OptimisticPatchQueue<Doc>()
    const generation = queue.nextRefreshGeneration()
    queue.completeRefresh(generation)
    const id = queue.add(setFlag('a', true))
    expect(queue.settle(id, generation)).toBe(true)
    expect(queue.size).toBe(0)
  })

  it('handles refreshes completing out of order', () => {
    const queue = new OptimisticPatchQueue<Doc>()
    const a = queue.add(setFlag('a', true))
    const b = queue.add(setFlag('b', true))
    const genA = queue.nextRefreshGeneration()
    queue.settle(a, genA)
    const genB = queue.nextRefreshGeneration()
    queue.settle(b, genB)

    expect(queue.completeRefresh(genB).sort()).toEqual([a, b].sort())
    expect(queue.completeRefresh(genA)).toEqual([])
    expect(queue.size).toBe(0)
  })
})

describe('SerialChannels', () => {
  it('runs tasks on the same channel strictly in order, never overlapping', async () => {
    const channels = new SerialChannels()
    const log: string[] = []
    const gates = [deferred(), deferred(), deferred()]

    const runs = gates.map((gate, index) =>
      channels.run('reorder', async () => {
        log.push(`start ${index}`)
        await gate.promise
        log.push(`end ${index}`)
        return index
      }),
    )

    await flush()
    expect(log).toEqual(['start 0'])
    // Finishing a later gate first must not let its task jump the queue.
    gates[2].resolve()
    gates[1].resolve()
    await flush()
    expect(log).toEqual(['start 0'])
    gates[0].resolve()
    expect(await Promise.all(runs)).toEqual([0, 1, 2])
    expect(log).toEqual(['start 0', 'end 0', 'start 1', 'end 1', 'start 2', 'end 2'])
  })

  it('runs different channels concurrently', async () => {
    const channels = new SerialChannels()
    const gate = deferred()
    let otherRan = false
    const blocked = channels.run('a', () => gate.promise)
    await channels.run('b', async () => {
      otherRan = true
    })
    expect(otherRan).toBe(true)
    gate.resolve()
    await blocked
  })

  it('coalesces queued last-write-wins tasks and shares the outcome', async () => {
    const channels = new SerialChannels()
    const sent: string[][] = []
    const gate = deferred()
    const send = (order: string[]) => async () => {
      sent.push(order)
      if (sent.length === 1) await gate.promise
      return order
    }

    const first = channels.run('reorder', send(['b', 'a', 'c']), { coalesce: true })
    await flush()
    const second = channels.run('reorder', send(['b', 'c', 'a']), { coalesce: true })
    const third = channels.run('reorder', send(['c', 'b', 'a']), { coalesce: true })
    expect(channels.queued('reorder')).toBe(1)

    gate.resolve()
    expect(await first).toEqual(['b', 'a', 'c'])
    expect(await second).toEqual(['c', 'b', 'a'])
    expect(await third).toEqual(['c', 'b', 'a'])
    // Only the running request and the latest order reached the server.
    expect(sent).toEqual([
      ['b', 'a', 'c'],
      ['c', 'b', 'a'],
    ])
  })

  it('rejects only the failed task and keeps draining the channel', async () => {
    const channels = new SerialChannels()
    const failing = channels.run('x', async () => {
      throw new Error('boom')
    })
    const next = channels.run('x', async () => 'ok')
    await expect(failing).rejects.toThrow('boom')
    expect(await next).toBe('ok')
    expect(channels.isRunning('x')).toBe(false)
  })
})

describe('RefreshScheduler', () => {
  it('collapses bursts into one running and one trailing refresh', async () => {
    const gates: Array<Deferred> = []
    const scopes: string[] = []
    const completed: number[] = []
    const busy: boolean[] = []
    const scheduler = new RefreshScheduler<'admin' | 'all'>({
      refresh: (scope) => {
        scopes.push(scope)
        const gate = deferred()
        gates.push(gate)
        return gate.promise
      },
      merge: (a, b) => (a === 'all' || b === 'all' ? 'all' : 'admin'),
      onComplete: (generation) => completed.push(generation),
      onIdleChange: (value) => busy.push(value),
    })

    scheduler.request('admin', 1)
    scheduler.request('admin', 2)
    scheduler.request('all', 3)
    expect(scopes).toEqual(['admin'])

    gates[0].resolve()
    await flush()
    expect(completed).toEqual([1])
    // Generations 2 and 3 share one trailing refresh with the widest scope.
    expect(scopes).toEqual(['admin', 'all'])

    gates[1].resolve()
    await flush()
    expect(completed).toEqual([1, 3])
    expect(busy).toEqual([true, false])
    expect(scheduler.isRunning).toBe(false)
  })

  it('still completes the generation when a refresh fails', async () => {
    const completed: number[] = []
    const scheduler = new RefreshScheduler<'admin'>({
      refresh: async () => {
        throw new Error('network')
      },
      merge: (a) => a,
      onComplete: (generation) => completed.push(generation),
    })
    scheduler.request('admin', 1)
    await flush()
    expect(completed).toEqual([1])
  })
})

describe('rapid serialized reorders (end to end)', () => {
  it('updates the order on every click and never lets an older response win', async () => {
    const queue = new OptimisticPatchQueue<Doc>()
    const channels = new SerialChannels()
    let server = base()
    const completed: number[] = []
    const refreshGates: Array<Deferred> = []
    const requestGates: Array<Deferred> = []
    const serverRequests: string[][] = []

    const scheduler = new RefreshScheduler<'admin'>({
      refresh: async () => {
        const gate = deferred()
        refreshGates.push(gate)
        await gate.promise
      },
      merge: (a) => a,
      onComplete: (generation) => {
        completed.push(generation)
        queue.completeRefresh(generation)
      },
    })

    const view = () => queue.apply(server)

    function click(index: number, offset: -1 | 1) {
      const order = moveItem(view().items, index, offset)
      const id = queue.add(setOrder(order))
      return channels
        .run(
          'reorder',
          async () => {
            serverRequests.push(order)
            const gate = deferred()
            requestGates.push(gate)
            await gate.promise
            server = setOrder(order)(server)
          },
          { coalesce: true },
        )
        .then(() => {
          const generation = queue.nextRefreshGeneration()
          queue.settle(id, generation)
          scheduler.request('admin', generation)
        })
    }

    // Move "d" to the top with three quick clicks; each click shows at 0ms.
    const clicks = [click(3, -1)]
    expect(view().items).toEqual(['a', 'b', 'd', 'c'])
    clicks.push(click(2, -1))
    expect(view().items).toEqual(['a', 'd', 'b', 'c'])
    clicks.push(click(1, -1))
    expect(view().items).toEqual(['d', 'a', 'b', 'c'])

    await flush()
    // First request is in flight; clicks 2 and 3 coalesced into one queued request.
    expect(serverRequests).toEqual([['a', 'b', 'd', 'c']])
    requestGates[0].resolve()
    await flush()
    expect(serverRequests).toEqual([
      ['a', 'b', 'd', 'c'],
      ['d', 'a', 'b', 'c'],
    ])
    // Server data is behind, but the optimistic view still shows the latest click.
    expect(view().items).toEqual(['d', 'a', 'b', 'c'])

    requestGates[1].resolve()
    await Promise.all(clicks)
    expect(server.items).toEqual(['d', 'a', 'b', 'c'])
    expect(view().items).toEqual(['d', 'a', 'b', 'c'])

    while (refreshGates.some((gate) => gate)) {
      const gate = refreshGates.shift()
      if (!gate) break
      gate.resolve()
      await flush()
    }
    expect(queue.size).toBe(0)
    expect(view().items).toEqual(['d', 'a', 'b', 'c'])
  })
})
