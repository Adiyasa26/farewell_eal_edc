import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import {
  AwardIcon,
  CalendarRangeIcon,
  CirclePauseIcon,
  ShieldCheckIcon,
  ShieldXIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import type { AdminShellData } from '@/lib/app-types'
import { cn } from '@/lib/utils'

type AdminSection = 'sessions' | 'nominees' | 'categories'

/** Which top-level admin section a pathname belongs to (null outside `/admin`). */
export function adminSectionOf(pathname: string | null | undefined): AdminSection | null {
  if (!pathname) return null
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/admin' || path.startsWith('/admin/sessions')) return 'sessions'
  if (path === '/admin/nominees' || path.startsWith('/admin/nominees/')) return 'nominees'
  if (path === '/admin/categories' || path.startsWith('/admin/categories/')) return 'categories'
  return null
}

/** The `/admin/sessions/<id>` prefix of a pathname, if any. */
export function sessionWorkspacePrefix(pathname: string | null | undefined): string | null {
  const match = pathname?.match(/^\/admin\/sessions\/[^/]+/)
  return match ? match[0] : null
}

/**
 * Current (resolved) and pending pathnames. `pendingPath` is only set during a
 * real navigation, not during background `router.invalidate()` refreshes.
 */
export function useAdminNavigationState() {
  return useRouterState({
    select: (state) => ({
      currentPath: state.resolvedLocation?.pathname ?? state.location.pathname,
      pendingPath:
        state.isLoading && state.location.href !== state.resolvedLocation?.href ? state.location.pathname : null,
    }),
  })
}

const NAV_ITEMS: Array<{
  section: AdminSection
  label: string
  to: '/admin' | '/admin/nominees' | '/admin/categories'
  icon: LucideIcon
  count: (data: AdminShellData) => number
}> = [
  { section: 'sessions', label: 'Sessions', to: '/admin', icon: CalendarRangeIcon, count: (data) => data.counts.sessions },
  {
    section: 'nominees',
    label: 'Nominees',
    to: '/admin/nominees',
    icon: UsersIcon,
    count: (data) => data.counts.nomineeGroups,
  },
  {
    section: 'categories',
    label: 'Categories',
    to: '/admin/categories',
    icon: AwardIcon,
    count: (data) => data.counts.categories,
  },
]

export function AdminShell({ data }: { data: AdminShellData }) {
  const { currentPath, pendingPath } = useAdminNavigationState()
  const activeSection = adminSectionOf(currentPath)
  const pendingSection = pendingPath && pendingPath !== currentPath ? adminSectionOf(pendingPath) : null
  // Switching tabs inside one session workspace dims only that workspace's own outlet.
  const currentWorkspace = sessionWorkspacePrefix(currentPath)
  const isInnerWorkspaceSwitch =
    currentWorkspace !== null && currentWorkspace === sessionWorkspacePrefix(pendingPath)
  const isTransitioning = pendingSection !== null && !isInnerWorkspaceSwitch

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 px-4 py-8 sm:gap-8 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Admin</h1>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {data.liveSession ? (
              <Badge asChild className="max-w-full gap-1.5 px-2.5 py-1 text-sm">
                <Link to="/admin/sessions/$sessionId" params={{ sessionId: data.liveSession.id }}>
                  <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-current" />
                  <span className="truncate">Live: {data.liveSession.name}</span>
                </Link>
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-sm text-muted-foreground">
                <CirclePauseIcon />
                No live session
              </Badge>
            )}
            {data.adminOrg.name && (
              <Badge variant="secondary" className="max-w-full gap-1.5 px-2.5 py-1 text-sm">
                <ShieldCheckIcon />
                <span className="truncate">{data.adminOrg.name}</span>
              </Badge>
            )}
          </div>
        </div>

        <nav aria-label="Admin sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div className="inline-flex min-w-max items-center gap-1 rounded-lg bg-muted p-1">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.section
              const isPending = pendingSection === item.section
              return (
                <Button
                  key={item.section}
                  asChild
                  size="sm"
                  variant="ghost"
                  className={cn(
                    'text-muted-foreground hover:bg-background/60',
                    isActive && 'bg-background text-foreground shadow-sm hover:bg-background',
                  )}
                >
                  <Link to={item.to} aria-current={isActive ? 'page' : undefined}>
                    {isPending ? <Spinner data-icon="inline-start" /> : <item.icon data-icon="inline-start" />}
                    {item.label}
                    <Badge variant={isActive ? 'secondary' : 'outline'} className="tabular-nums">
                      {item.count(data)}
                    </Badge>
                  </Link>
                </Button>
              )
            })}
          </div>
        </nav>
      </header>

      <div
        className={cn(
          'flex min-w-0 flex-col gap-6 transition-opacity duration-200 sm:gap-8',
          isTransitioning && 'pointer-events-none opacity-50',
        )}
        aria-busy={isTransitioning || undefined}
      >
        <Outlet />
      </div>
    </div>
  )
}

/** Page title row shared by the admin hub pages. */
export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        {description && <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function AccessDenied() {
  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md animate-in duration-500 fade-in">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <ShieldXIcon className="size-6" />
          </div>
          <CardTitle className="text-xl">Admins only</CardTitle>
          <CardDescription className="text-balance">
            This area is for the awards organizers. If you should have access, ask an organizer to add your account to
            the admin organization in Clerk.
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center">
          <Button asChild>
            <Link to="/">Back to my ballot</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  )
}

export function AdminSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-7 w-48 rounded-full" />
      </div>
      <Skeleton className="h-10 w-full max-w-md rounded-lg" />
      <AdminPageSkeleton />
    </div>
  )
}

/** Placeholder for a nested admin page while its loader runs. */
export function AdminPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-48 rounded-xl" />
        ))}
      </div>
    </div>
  )
}

/** `Admin › {section} › {current}` trail for nested admin workspaces. */
export function AdminBreadcrumb({
  section,
  current,
}: {
  section: { label: string; to: '/admin' | '/admin/nominees' | '/admin/categories' }
  current: string
}) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link to="/admin">Admin</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link to={section.to} activeOptions={{ exact: true }}>
              {section.label}
            </Link>
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem className="min-w-0">
          <BreadcrumbPage className="truncate">{current}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}
