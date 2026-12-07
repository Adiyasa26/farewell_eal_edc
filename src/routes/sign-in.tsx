import { useAuth, useSignIn } from '@clerk/tanstack-react-start'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { TrophyIcon } from 'lucide-react'
import { useState } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { getErrorMessage } from '@/lib/format'

export const Route = createFileRoute('/sign-in')({
  beforeLoad: ({ context }) => {
    if (context.bootstrap.user) {
      throw redirect({ to: '/' })
    }
  },
  head: () => ({ meta: [{ title: 'Sign in · Company Farewell Awards' }] }),
  component: SignInPage,
})

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" data-icon="inline-start">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.92l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.53 11.53 0 0 0 12 0 12 12 0 0 0 1.28 6.62l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z"
      />
    </svg>
  )
}

function SignInPage() {
  const { bootstrap } = Route.useRouteContext()
  const { isLoaded } = useAuth()
  const { signIn, fetchStatus } = useSignIn()
  const [isRedirecting, setIsRedirecting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const eventName = bootstrap.settings?.eventName ?? 'Company Farewell Awards'
  const eventSubtitle =
    bootstrap.settings?.eventSubtitle ?? 'Celebrate the people who made this journey unforgettable.'
  const isBusy = isRedirecting || fetchStatus === 'fetching'

  async function continueWithGoogle() {
    setError(null)
    setIsRedirecting(true)
    try {
      // Core 3 SSO: Clerk redirects to Google, returns to /sso-callback,
      // then sends the user to `redirectUrl` once the session is active.
      const result = await signIn.sso({
        strategy: 'oauth_google',
        redirectCallbackUrl: '/sso-callback',
        redirectUrl: '/',
      })
      if (result.error) {
        setError(getErrorMessage(result.error, 'Google sign-in could not start. Please try again.'))
        setIsRedirecting(false)
      }
    } catch (caught) {
      setError(getErrorMessage(caught, 'Google sign-in could not start. Please try again.'))
      setIsRedirecting(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md animate-in duration-500 fade-in slide-in-from-bottom-4">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <TrophyIcon className="size-6" />
          </div>
          <CardTitle className="text-2xl tracking-tight">{eventName}</CardTitle>
          <CardDescription className="text-base text-balance">{eventSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Button
            size="lg"
            variant="outline"
            className="w-full"
            disabled={!isLoaded || isBusy}
            onClick={continueWithGoogle}
          >
            {isBusy ? <Spinner data-icon="inline-start" /> : <GoogleMark />}
            Continue with Google
          </Button>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {/* Clerk mounts its bot-protection challenge here when needed. */}
          <div id="clerk-captcha" />
        </CardContent>
        <CardFooter className="justify-center">
          <p className="text-center text-sm text-muted-foreground">
            Use your company Google account. Each person can submit one ballot.
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
