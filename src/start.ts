import { clerkMiddleware } from '@clerk/tanstack-react-start/server'
import { createStart } from '@tanstack/react-start'
import { getClerkPublishableKey, getClerkSecretKey } from '@/lib/env'

export const startInstance = createStart(() => {
  const isClerkConfigured = Boolean(
    getClerkPublishableKey() && getClerkSecretKey(),
  )

  return {
    requestMiddleware: isClerkConfigured ? [clerkMiddleware()] : [],
  }
})
