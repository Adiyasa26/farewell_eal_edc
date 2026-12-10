import { ClerkProvider } from '@clerk/tanstack-react-start'
import { shadcn } from '@clerk/ui/themes'
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router'
import { CompassIcon, RefreshCwIcon, TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { AppHeader } from '@/components/app-header'
import { AuthSync } from '@/components/auth-sync'
import { SetupChecklist } from '@/components/setup-checklist'
import { ThemeProvider, themeInitScript } from '@/components/theme-provider'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { getCachedBootstrap, invalidateBootstrapCache } from '@/lib/bootstrap-cache'
import { getClerkPublishableKey } from '@/lib/env'
import { getErrorMessage } from '@/lib/format'
import { getAppBootstrap } from '@/server/functions/event'
import appCss from '@/styles/app.css?url'

export const Route = createRootRoute({
  beforeLoad: async () => {
    const bootstrap = await getCachedBootstrap(() => getAppBootstrap())
    return { bootstrap }
  },
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'color-scheme', content: 'light dark' },
      { title: 'EAL EDC FAREWELL' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
  errorComponent: RootErrorComponent,
  notFoundComponent: NotFoundComponent,
})

function RootComponent() {
  const { bootstrap } = Route.useRouteContext()
  const publishableKey = getClerkPublishableKey()

  // Without a publishable key there is no ClerkProvider, so Clerk hooks in
  // child routes would throw. Render the setup checklist instead.
  if (!publishableKey) {
    return (
      <>
        <AppHeader bootstrap={bootstrap} clerkEnabled={false} />
        <main>
          <SetupChecklist envStatus={bootstrap.envStatus} />
        </main>
      </>
    )
  }

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      signInUrl="/sign-in"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/sign-in"
      appearance={{ theme: shadcn }}
    >
      <AuthSync bootstrapUserId={bootstrap.user?.userId ?? null} />
      <AppHeader bootstrap={bootstrap} />
      <main>
        {bootstrap.envStatus.isFullyConfigured ? (
          <Outlet />
        ) : (
          <SetupChecklist envStatus={bootstrap.envStatus} />
        )}
      </main>
    </ClerkProvider>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // The inline script sets the theme class before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <HeadContent />
      </head>
      <body className="min-h-svh">
        <ThemeProvider>
          <TooltipProvider delayDuration={200}>
            {children}
            <Toaster position="top-center" closeButton />
          </TooltipProvider>
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  )
}

function RootErrorComponent({ error }: ErrorComponentProps) {
  const router = useRouter()

  return (
    <main className="flex min-h-svh items-center justify-center px-4">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TriangleAlertIcon />
          </EmptyMedia>
          <EmptyTitle>Something went wrong</EmptyTitle>
          <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex gap-2">
            <Button
              onClick={() => {
                invalidateBootstrapCache()
                void router.invalidate()
              }}
            >
              <RefreshCwIcon data-icon="inline-start" />
              Try again
            </Button>
            <Button variant="outline" asChild>
              <Link to="/">Go home</Link>
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </main>
  )
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CompassIcon />
          </EmptyMedia>
          <EmptyTitle>Page not found</EmptyTitle>
          <EmptyDescription>The page you are looking for does not exist.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/">Back to the awards</Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  )
}
