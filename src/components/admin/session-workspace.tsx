import { Link, Outlet, useNavigate } from '@tanstack/react-router'
import {
  ArrowLeftIcon,
  AwardIcon,
  BarChart3Icon,
  CopyIcon,
  EyeOffIcon,
  LayoutDashboardIcon,
  RadioIcon,
  SearchXIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import type { AdminSessionData } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import { deleteSession } from '@/server/functions/admin'
import { AdminBreadcrumb, useAdminNavigationState } from './admin-shell'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { LiveToggleButton, PresentButton, useCreateSession } from './session-actions'
import { CreateSessionDialog } from './session-dialogs'
import { resultsStatusLabel } from './session-utils'
import { useAdminAction } from './use-admin-action'

export function SessionNotFound() {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminBreadcrumb section={{ label: 'Sessions', to: '/admin' }} current="Not found" />
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchXIcon />
          </EmptyMedia>
          <EmptyTitle>Session not found</EmptyTitle>
          <EmptyDescription>It may have been deleted, or the link is incorrect.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/admin">
              <ArrowLeftIcon data-icon="inline-start" />
              Back to Sessions
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  )
}

export function SessionWorkspace({ data }: { data: AdminSessionData }) {
  const { session } = data
  const { currentPath, pendingPath } = useAdminNavigationState()
  const base = `/admin/sessions/${session.id}`
  const normalize = (path: string | null) => (path ? path.replace(/\/+$/, '') : null)
  const current = normalize(currentPath)
  const pending = normalize(pendingPath)
  const isTabSwitch = pending !== null && pending !== current && pending.startsWith(base) && current?.startsWith(base)

  const tabs: Array<{
    label: string
    to:
      | '/admin/sessions/$sessionId'
      | '/admin/sessions/$sessionId/categories'
      | '/admin/sessions/$sessionId/nominees'
      | '/admin/sessions/$sessionId/results'
    path: string
    icon: LucideIcon
    badge?: { text: string; destructive?: boolean }
  }> = [
    { label: 'Overview', to: '/admin/sessions/$sessionId', path: base, icon: LayoutDashboardIcon },
    {
      label: 'Categories',
      to: '/admin/sessions/$sessionId/categories',
      path: `${base}/categories`,
      icon: AwardIcon,
      badge: { text: `${session.enabledCategoriesCount}/${session.categoriesCount}` },
    },
    {
      label: 'Nominees',
      to: '/admin/sessions/$sessionId/nominees',
      path: `${base}/nominees`,
      icon: UsersIcon,
      badge: { text: String(session.divisionsCount) },
    },
    {
      label: 'Results',
      to: '/admin/sessions/$sessionId/results',
      path: `${base}/results`,
      icon: BarChart3Icon,
      badge:
        session.pendingTiebreaksCount > 0
          ? { text: String(session.pendingTiebreaksCount), destructive: true }
          : undefined,
    },
  ]

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminBreadcrumb section={{ label: 'Sessions', to: '/admin' }} current={session.name} />
      <SessionHeader data={data} />
      {!session.isActive && <NotLiveBanner data={data} />}

      <nav aria-label="Session sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex min-w-max items-center gap-1 border-b">
          {tabs.map((tab) => {
            const isActive = current === tab.path
            const isPending = isTabSwitch && pending === tab.path
            return (
              <Button
                key={tab.path}
                asChild
                variant="ghost"
                size="sm"
                className={cn(
                  '-mb-px rounded-b-none border-b-2 border-transparent text-muted-foreground',
                  isActive && 'border-primary text-foreground',
                )}
              >
                <Link
                  to={tab.to}
                  params={{ sessionId: session.id }}
                  activeOptions={{ exact: true }}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {isPending ? <Spinner data-icon="inline-start" /> : <tab.icon data-icon="inline-start" />}
                  {tab.label}
                  {tab.badge && (
                    <Badge variant={tab.badge.destructive ? 'destructive' : 'outline'} className="tabular-nums">
                      {tab.badge.text}
                    </Badge>
                  )}
                </Link>
              </Button>
            )
          })}
        </div>
      </nav>

      <div
        className={cn(
          'flex min-w-0 flex-col gap-6 transition-opacity duration-200',
          isTabSwitch && 'pointer-events-none opacity-50',
        )}
        aria-busy={isTabSwitch || undefined}
      >
        <Outlet />
      </div>
    </div>
  )
}

function SessionHeader({ data }: { data: AdminSessionData }) {
  const { session } = data
  const navigate = useNavigate()
  const { run } = useAdminAction()
  const createSession = useCreateSession()
  const [duplicateOpen, setDuplicateOpen] = useState(false)

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {session.isActive ? (
            <Badge>
              <RadioIcon />
              Live
            </Badge>
          ) : (
            <Badge variant="outline">Draft</Badge>
          )}
          <Badge variant={session.votingOpen ? 'secondary' : 'outline'}>
            {session.votingOpen ? 'Voting open' : 'Voting closed'}
          </Badge>
          <Badge variant="outline">{resultsStatusLabel(session)}</Badge>
          {data.nomineeGroup ? (
            <Badge asChild variant="secondary" className="max-w-full">
              <Link to="/admin/nominees/$groupId" params={{ groupId: data.nomineeGroup.id }}>
                <UsersIcon />
                <span className="truncate">{data.nomineeGroup.name}</span>
              </Link>
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400"
            >
              <TriangleAlertIcon />
              No Nominee Group
            </Badge>
          )}
        </div>
        <h2 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{session.name}</h2>
        {session.subtitle && <p className="max-w-2xl text-muted-foreground">{session.subtitle}</p>}
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        <LiveToggleButton session={session} />
        <PresentButton session={session} />
        <Button variant="outline" size="sm" onClick={() => setDuplicateOpen(true)}>
          <CopyIcon data-icon="inline-start" />
          Duplicate
        </Button>
        <ConfirmDeleteDialog
          title={`Delete “${session.name}”?`}
          description={
            <>
              This deletes the session&apos;s ballot setup, {pluralize(data.totalVoters, 'registered voter')} and{' '}
              {pluralize(data.totalSubmissions, 'submitted ballot')}.{' '}
              {session.isActive && 'Voters will see no live session until you make another one live. '}
              Nominee Groups and library categories are kept. This cannot be undone.
            </>
          }
          trigger={
            <Button variant="outline" size="sm" className="text-destructive">
              <Trash2Icon data-icon="inline-start" />
              Delete
            </Button>
          }
          onConfirm={() =>
            run(
              'delete-session',
              async () => {
                const result = await deleteSession({ data: { id: session.id } })
                await navigate({ to: '/admin' })
                return result
              },
              `Deleted “${session.name}”.`,
              { affectsBootstrap: session.isActive },
            )
          }
        />
      </div>

      <CreateSessionDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        sessions={data.allSessions}
        nomineeGroups={data.availableNomineeGroups}
        copyFromSessionId={session.id}
        onCreate={createSession}
      />
    </div>
  )
}

function NotLiveBanner({ data }: { data: AdminSessionData }) {
  const { session, liveSession } = data

  return (
    <Alert className="border-amber-500/50 bg-amber-500/5">
      <EyeOffIcon />
      <AlertTitle>This session is not live — voters can&apos;t see it</AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <span>
          {liveSession ? (
            <>
              Voters currently see “
              <Link
                to="/admin/sessions/$sessionId"
                params={{ sessionId: liveSession.id }}
                className="font-medium text-foreground underline underline-offset-4"
              >
                {liveSession.name}
              </Link>
              ”.
            </>
          ) : (
            'No session is live to voters right now.'
          )}
        </span>
        <LiveToggleButton session={session} liveLabel="Make this session live" className="w-full sm:w-auto" />
      </AlertDescription>
    </Alert>
  )
}
