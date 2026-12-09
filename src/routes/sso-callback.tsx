import { AuthenticateWithRedirectCallback } from '@clerk/tanstack-react-start'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'

export const Route = createFileRoute('/sso-callback')({
  head: () => ({ meta: [{ title: 'Signing you in…' }] }),
  component: SsoCallbackPage,
})

function SsoCallbackPage() {
  useEffect(() => {
    invalidateBootstrapCache()
  }, [])

  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-sm animate-in duration-300 fade-in">
        <CardHeader className="items-center text-center">
          <Spinner className="mx-auto mb-2 size-6 text-primary" />
          <CardTitle>Signing you in</CardTitle>
          <CardDescription>Finishing your Google sign-in. This only takes a moment.</CardDescription>
        </CardHeader>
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
