import { useAuth } from '@clerk/tanstack-react-start'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'

/**
 * Keeps the root bootstrap in sync with Clerk's client-side session.
 *
 * Clerk signs out (and switches accounts) without a full page reload, so the
 * 30s client bootstrap cache could still hold the previous user. When Clerk's
 * `userId` disagrees with the bootstrap, drop the cache and reload the route
 * tree so guards like `/sign-in` and `/` see the real auth state.
 */
export function AuthSync({ bootstrapUserId }: { bootstrapUserId: string | null }) {
  const { isLoaded, userId } = useAuth()
  const router = useRouter()
  // One refresh per mismatch, so a persistent disagreement cannot loop.
  const lastSyncedKey = useRef<string | null>(null)

  useEffect(() => {
    if (!isLoaded) return
    const clerkUserId = userId ?? null
    if (clerkUserId === bootstrapUserId) {
      lastSyncedKey.current = null
      return
    }
    const key = `${clerkUserId ?? ''}|${bootstrapUserId ?? ''}`
    if (lastSyncedKey.current === key) return
    lastSyncedKey.current = key
    invalidateBootstrapCache()
    void router.invalidate()
  }, [isLoaded, userId, bootstrapUserId, router])

  return null
}
