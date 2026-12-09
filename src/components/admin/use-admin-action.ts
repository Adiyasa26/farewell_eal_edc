import { useCallback } from 'react'
import { useAdminOptimistic, type AdminMutation } from './admin-optimistic'

export type { AdminMutation } from './admin-optimistic'

type RunOptions<T> = Omit<AdminMutation<T>, 'key' | 'action' | 'success'>

/**
 * Admin mutations backed by the optimistic overlay. Nothing is frozen while a
 * request is in flight: `isPending(key)` only marks the control that started
 * it, and the dashboard refreshes in the background afterwards.
 *
 * - `mutate({ ... })` takes the full option set (optimistic patch, queue key, bootstrap flags).
 * - `run(key, action, success, options)` is shorthand for the same thing.
 * - `fire(mutation)` starts an optimistic mutation and returns `true` at once,
 *   so dialogs can close without waiting for the network.
 */
export function useAdminAction() {
  const { mutate, isPending, isSyncing, pendingCount } = useAdminOptimistic()

  const run = useCallback(
    <T,>(
      key: string,
      action: () => Promise<T>,
      success?: string | ((result: T) => string),
      options: RunOptions<T> = {},
    ): Promise<boolean> => mutate({ key, action, success, ...options }),
    [mutate],
  )

  const fire = useCallback(
    <T,>(mutation: AdminMutation<T>): Promise<boolean> => {
      void mutate(mutation)
      return Promise.resolve(true)
    },
    [mutate],
  )

  return { mutate, run, fire, isPending, isSyncing, pendingCount }
}
