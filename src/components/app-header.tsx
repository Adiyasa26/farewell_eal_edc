import { UserButton } from '@clerk/tanstack-react-start'
import { Link } from '@tanstack/react-router'
import { LockIcon, LockOpenIcon, LogInIcon, ShieldCheckIcon, TrophyIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeToggle } from '@/components/theme-toggle'
import type { AppBootstrap } from '@/lib/app-types'

const ACTIVE_LINK_PROPS = { className: 'bg-accent text-accent-foreground' }

export function AppHeader({
  bootstrap,
  clerkEnabled = true,
}: {
  bootstrap: AppBootstrap | null
  clerkEnabled?: boolean
}) {
  const eventName = bootstrap?.settings?.eventName ?? 'Company Farewell Awards'
  const isSignedIn = Boolean(bootstrap?.user)
  const isAdmin = bootstrap?.isAdmin === true
  const isResultsOpen = bootstrap?.settings?.isResultsOpen === true
  const divisionName = bootstrap?.voterProfile?.divisionName ?? null

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link to="/" className="flex min-w-0 items-center gap-2 rounded-md font-semibold tracking-tight text-foreground">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <TrophyIcon className="size-4" />
          </span>
          <span className="truncate">{eventName}</span>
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

        <nav className="ml-auto flex items-center gap-1">
          {isSignedIn && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/results" activeProps={ACTIVE_LINK_PROPS}>
                {isResultsOpen ? <LockOpenIcon data-icon="inline-start" /> : <LockIcon data-icon="inline-start" />}
                Results
              </Link>
            </Button>
          )}
          {isSignedIn && isAdmin && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin" activeProps={ACTIVE_LINK_PROPS}>
                <ShieldCheckIcon data-icon="inline-start" />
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
    </header>
  )
}
