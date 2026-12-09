import { useRouter } from '@tanstack/react-router'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import type { AdminDashboardData, AppBootstrap } from '@/lib/app-types'
import { invalidateBootstrapCache, patchBootstrapCache } from '@/lib/bootstrap-cache'
import { getErrorMessage } from '@/lib/format'
import {
  OptimisticPatchQueue,
  RefreshScheduler,
  SerialChannels,
  type Patch,
} from '@/lib/optimistic-patches'

type Data = AdminDashboardData

export interface AdminMutation<T> {
  /** Pending key shown as a spinner on the control that started the mutation. */
  key: string
  action: () => Promise<T>
  /** Applied at 0ms, before the request is sent. Rolled back if the action fails. */
  optimistic?: Patch<Data>
  /** Applied as soon as the action returns, e.g. inserting a row with its server id. */
  onResult?: (result: T) => Patch<Data> | null | undefined
  success?: string | ((result: T) => string)
  /** Serializes mutations sharing this key so responses can never apply out of order. */
  queueKey?: string
  /** Lets a newer queued mutation on `queueKey` replace an older one that has not started ("last write wins"). */
  coalesce?: boolean
  /** True when the change is visible in the root bootstrap (live session, header, ballot). */
  affectsBootstrap?: boolean
  bootstrapPatch?: (bootstrap: AppBootstrap) => AppBootstrap
  /** Runs after success, before the background refresh (e.g. navigation). */
  onSuccess?: (result: T) => void | Promise<unknown>
  /** Skip the background refresh, e.g. when `onSuccess` navigates and the next loader brings fresh data. */
  skipRefresh?: boolean
}

interface AdminOptimisticContextValue {
  optimisticData: Data
  /** Mutations in flight or waiting for their refresh. */
  pendingCount: number
  isSyncing: boolean
  isPending: (key: string) => boolean
  /** Resolves (true/false) as soon as the action settles; refreshes continue in the background. */
  mutate: <T>(mutation: AdminMutation<T>) => Promise<boolean>
}

const AdminOptimisticContext = createContext<AdminOptimisticContextValue | null>(null)

type RefreshScope = 'admin' | 'all'

export function AdminOptimisticProvider({ data, children }: { data: Data; children: ReactNode }) {
  const router = useRouter()
  const queueRef = useRef<OptimisticPatchQueue<Data> | null>(null)
  queueRef.current ??= new OptimisticPatchQueue<Data>()
  const channelsRef = useRef<SerialChannels | null>(null)
  channelsRef.current ??= new SerialChannels()

  const [version, setVersion] = useState(0)
  const [pendingKeys, setPendingKeys] = useState<ReadonlyMap<string, number>>(new Map())
  const [inflight, setInflight] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const bump = useCallback(() => setVersion((value) => value + 1), [])

  const schedulerRef = useRef<RefreshScheduler<RefreshScope> | null>(null)
  schedulerRef.current ??= new RefreshScheduler<RefreshScope>({
    refresh: async (scope) => {
      if (scope === 'all') {
        invalidateBootstrapCache()
        await router.invalidate()
      } else {
        // Only the admin loader: the root bootstrap (and its cache) is untouched.
        await router.invalidate({ filter: (match) => match.routeId === '/admin' })
      }
    },
    merge: (a, b) => (a === 'all' || b === 'all' ? 'all' : 'admin'),
    onComplete: (generation) => {
      if (queueRef.current!.completeRefresh(generation).length > 0) bump()
    },
    onIdleChange: setRefreshing,
  })

  const changeKey = useCallback((key: string, delta: 1 | -1) => {
    setPendingKeys((current) => {
      const next = new Map(current)
      const count = (next.get(key) ?? 0) + delta
      if (count > 0) next.set(key, count)
      else next.delete(key)
      return next
    })
  }, [])

  const mutate = useCallback(
    async <T,>(mutation: AdminMutation<T>): Promise<boolean> => {
      const queue = queueRef.current!
      const channels = channelsRef.current!
      const scheduler = schedulerRef.current!
      const patchIds: number[] = []

      if (mutation.optimistic) {
        patchIds.push(queue.add(mutation.optimistic))
        bump()
      }
      if (mutation.affectsBootstrap && mutation.bootstrapPatch) {
        patchBootstrapCache<AppBootstrap>(mutation.bootstrapPatch)
      }
      changeKey(mutation.key, 1)
      setInflight((value) => value + 1)

      let result: T
      try {
        result = mutation.queueKey
          ? await channels.run(mutation.queueKey, mutation.action, { coalesce: mutation.coalesce })
          : await mutation.action()
      } catch (error) {
        // Roll back only this mutation; other optimistic changes stay applied.
        for (const id of patchIds) queue.remove(id)
        if (mutation.affectsBootstrap) invalidateBootstrapCache()
        bump()
        changeKey(mutation.key, -1)
        setInflight((value) => value - 1)
        toast.error(getErrorMessage(error))
        return false
      }

      const resultPatch = mutation.onResult?.(result)
      if (resultPatch) patchIds.push(queue.add(resultPatch))
      bump()
      changeKey(mutation.key, -1)
      setInflight((value) => value - 1)

      if (mutation.success) {
        toast.success(typeof mutation.success === 'function' ? mutation.success(result) : mutation.success)
      }
      if (mutation.affectsBootstrap) invalidateBootstrapCache()

      // Follow-ups (navigation, background refresh) never hold the caller (e.g. a dialog) open.
      void (async () => {
        try {
          await mutation.onSuccess?.(result)
        } catch {
          // The mutation itself succeeded; a failed follow-up must not roll it back.
        }
        if (mutation.skipRefresh) {
          // The follow-up navigation's loader brought fresh data; retire only this mutation's patches.
          for (const id of patchIds) queue.remove(id)
          bump()
        } else {
          const generation = queue.nextRefreshGeneration()
          for (const id of patchIds) queue.settle(id, generation)
          scheduler.request(mutation.affectsBootstrap ? 'all' : 'admin', generation)
        }
      })()

      return true
    },
    [bump, changeKey],
  )

  const optimisticData = useMemo(
    () => queueRef.current!.apply(data),
    // `version` changes whenever the patch queue changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, version],
  )

  const pendingCount = Math.max(inflight, queueRef.current.size)
  const isPending = useCallback((key: string) => pendingKeys.has(key), [pendingKeys])

  const value = useMemo<AdminOptimisticContextValue>(
    () => ({
      optimisticData,
      pendingCount,
      isSyncing: pendingCount > 0 || refreshing,
      isPending,
      mutate,
    }),
    [optimisticData, pendingCount, refreshing, isPending, mutate],
  )

  return <AdminOptimisticContext.Provider value={value}>{children}</AdminOptimisticContext.Provider>
}

export function useAdminOptimistic(): AdminOptimisticContextValue {
  const context = useContext(AdminOptimisticContext)
  if (!context) throw new Error('useAdminOptimistic must be used inside <AdminOptimisticProvider>.')
  return context
}
