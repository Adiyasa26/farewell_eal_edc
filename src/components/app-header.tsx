import { UserButton } from '@clerk/tanstack-react-start'
import { Link, useRouterState } from '@tanstack/react-router'
import { LockIcon, LockOpenIcon, LogInIcon, ShieldCheckIcon, TrophyIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeToggle } from '@/components/theme-toggle'
import type { AppBootstrap } from '@/lib/app-types'
import { cn } from '@/lib/utils'

const ACTIVE_LINK_PROPS = { className: 'bg-accent text-accent-foreground' }

export function AppHeader({
  bootstrap,
  clerkEnabled = true,
}: {
  bootstrap: AppBootstrap | null
  clerkEnabled?: boolean
}) {
  const eventName = bootstrap?.activeSession?.name ?? 'EAL EDC FAREWELL'
  const isSignedIn = Boolean(bootstrap?.user)
  const isAdmin = bootstrap?.isAdmin === true
  const hasResults = bootstrap?.activeSession?.hasResults === true
  const isResultsOpen = hasResults && bootstrap?.activeSession?.isResultsOpen === true
  const divisionName = bootstrap?.voterProfile?.divisionName ?? null
  const pendingPath = useRouterState({
    select: (state) =>
      state.isLoading && state.location.href !== state.resolvedLocation?.href ? state.location.pathname : null,
  })
  const currentPath = useRouterState({
    select: (state) => state.resolvedLocation?.pathname ?? state.location.pathname,
  })
  // Spin only when entering Admin, not while moving between nested `/admin/*` pages.
  const isEnteringAdmin = pendingPath?.startsWith('/admin') === true && !currentPath.startsWith('/admin')

  return (
    // `data-app-header` lets the full-screen presentation hide the header.
    <header
      data-app-header
      className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70"
    >
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Link
          to="/"
          aria-label={eventName}
          className="flex min-w-0 items-center gap-2 rounded-md font-semibold tracking-tight text-foreground"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <TrophyIcon className="size-4" />
          </span>
          <span className="hidden truncate sm:inline">{eventName}</span>
        </Link>

        {divisionName && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge variant="secondary" className="hidden sm:inline-flex">
                {divisionName}
              </Badge>
            </TooltipTrigger>
            <TooltipContent>Your home division</TooltipContent>
          </Tooltip>
        )}

        <nav className="ml-auto flex shrink-0 items-center gap-1">
          {isSignedIn &&
            (hasResults ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/results" activeProps={ACTIVE_LINK_PROPS}>
                  {pendingPath === '/results' ? (
                    <Spinner data-icon="inline-start" />
                  ) : isResultsOpen ? (
                    <LockOpenIcon data-icon="inline-start" />
                  ) : (
                    <LockIcon data-icon="inline-start" />
                  )}
                  Results
                </Link>
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="inline-flex cursor-not-allowed">
                    <Button variant="ghost" size="sm" disabled>
                      <LockIcon data-icon="inline-start" />
                      Results
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-center">
                  No results yet — even admins cannot open results until at least one nomination is submitted.
                </TooltipContent>
              </Tooltip>
            ))}
          {isSignedIn && isAdmin && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin" activeProps={ACTIVE_LINK_PROPS}>
                {isEnteringAdmin ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <ShieldCheckIcon data-icon="inline-start" />
                )}
                Admin
              </Link>
            </Button>
          )}
          <ThemeToggle />
          {clerkEnabled && isSignedIn && (
            <div className="flex size-9 items-center justify-center">
              <UserButton fallback={<Skeleton className="size-7 rounded-full" />} />
            </div>
          )}
          {clerkEnabled && !isSignedIn && (
            <Button asChild size="sm">
              <Link to="/sign-in">
                <LogInIcon data-icon="inline-start" />
                Sign in
              </Link>
            </Button>
          )}
        </nav>
      </div>
      <RouteLoadingBar />
    </header>
  )
}

/** Transitions faster than this (cached or preloaded routes) never show the bar. */
const LOADING_BAR_DELAY_MS = 80

/**
 * A 2px progress bar on the header's bottom edge for slow route transitions.
 * Absolutely positioned, so it never shifts layout.
 */
function RouteLoadingBar() {
  // Only real navigations: background `router.invalidate()` refreshes keep the same location.
  const isLoading = useRouterState({
    select: (state) => state.isLoading && state.location.href !== state.resolvedLocation?.href,
  })
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (!isLoading) {
      setVisible(false)
      return
    }
    const timer = window.setTimeout(() => setVisible(true), LOADING_BAR_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [isLoading])

  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-x-0 -bottom-px h-0.5 overflow-hidden transition-opacity duration-300',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <div className={cn('h-full w-1/3 rounded-full bg-primary', visible && 'animate-route-loading')} />
    </div>
  )
}
