import { useRouter } from '@tanstack/react-router'
import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'
import { getErrorMessage } from '@/lib/format'

export interface AdminActionOptions {
  /** Set true when the mutation changes active session data visible in `__root` bootstrap. */
  affectsBootstrap?: boolean
}

/**
 * Runs an admin mutation with a pending key, toast feedback, and a route
 * refresh so every panel re-reads the admin route data (shell counts and nested pages). Resolves to `true` on
 * success so dialogs know when to close.
 */
export function useAdminAction() {
  const router = useRouter()
  const [pendingKey, setPendingKey] = useState<string | null>(null)

  const run = useCallback(
    async <T,>(
      key: string,
      action: () => Promise<T>,
      success?: string | ((result: T) => string),
      options?: AdminActionOptions,
    ): Promise<boolean> => {
      setPendingKey(key)
      try {
        const result = await action()
        if (success) toast.success(typeof success === 'function' ? success(result) : success)
        if (options?.affectsBootstrap) {
          invalidateBootstrapCache()
          await router.invalidate()
        } else {
          await router.invalidate({ filter: (match) => match.routeId.startsWith('/admin') })
        }
        return true
      } catch (error) {
        toast.error(getErrorMessage(error))
        return false
      } finally {
        setPendingKey(null)
      }
    },
    [router],
  )

  const isPending = useCallback((key: string) => pendingKey === key, [pendingKey])

  return { run, pendingKey, isPending, isBusy: pendingKey !== null }
}
