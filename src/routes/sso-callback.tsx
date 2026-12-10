import { AuthenticateWithRedirectCallback } from '@clerk/tanstack-react-start'
import { Link, createFileRoute } from '@tanstack/react-router'
import { RefreshCwIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'

/** After this long, assume the callback is stuck (blocked script, network, unhandled Clerk step). */
const STUCK_AFTER_MS = 15_000

export const Route = createFileRoute('/sso-callback')({
  head: () => ({ meta: [{ title: 'Signing you in…' }] }),
  component: SsoCallbackPage,
})

function SsoCallbackPage() {
  const [isStuck, setIsStuck] = useState(false)

  useEffect(() => {
    invalidateBootstrapCache()
    const timer = window.setTimeout(() => setIsStuck(true), STUCK_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm animate-in duration-300 fade-in">
        <CardHeader className="items-center text-center">
          <Spinner className="mx-auto mb-2 size-6 text-primary" />
          <CardTitle>{isStuck ? 'Still signing you in' : 'Signing you in'}</CardTitle>
          <CardDescription>
            {isStuck
              ? 'This is taking longer than expected. Your network or a browser extension may be blocking the sign-in. Try again, or go back and sign in once more.'
              : 'Finishing your Google sign-in. This only takes a moment.'}
          </CardDescription>
        </CardHeader>
        {isStuck && (
          <CardFooter className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button className="w-full sm:w-auto" onClick={() => window.location.reload()}>
              <RefreshCwIcon data-icon="inline-start" />
              Try again
            </Button>
            <Button variant="outline" className="w-full sm:w-auto" asChild>
              <Link to="/sign-in" reloadDocument>
                Back to sign in
              </Link>
            </Button>
          </CardFooter>
        )}
        <AuthenticateWithRedirectCallback
          signInUrl="/sign-in"
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
        />
        <div id="clerk-captcha" />
      </Card>
    </div>
  )
}
