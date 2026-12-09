import { Link } from '@tanstack/react-router'
import {
  AwardIcon,
  BarChart3Icon,
  Building2Icon,
  CalendarRangeIcon,
  LayoutDashboardIcon,
  PlusIcon,
  ShieldCheckIcon,
  ShieldXIcon,
  UsersIcon,
  VoteIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AdminDashboardData } from '@/lib/app-types'
import { AdminOptimisticProvider, useAdminOptimistic } from './admin-optimistic'
import { CategoriesTab } from './categories-tab'
import { DivisionsPeopleTab } from './divisions-people-tab'
import { OverviewTab } from './overview-tab'
import { ResultsTab } from './results-tab'
import { SessionBar } from './session-bar'
import { CreateSessionDialog } from './session-dialogs'
import { SessionsTab } from './sessions-tab'
import { useCreateSession } from './use-session-mutations'

export function AdminDashboard({ data }: { data: AdminDashboardData }) {
  return (
    <AdminOptimisticProvider data={data}>
      <AdminDashboardView />
    </AdminOptimisticProvider>
  )
}

function AdminDashboardView() {
  const { optimisticData: data, isSyncing } = useAdminOptimistic()
  const session = data.selectedSession

  return (
    <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-6 px-4 py-8 sm:gap-8 sm:px-6 sm:py-10">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Admin</h1>
          <p className="text-muted-foreground">
            {data.sessions.length === 1 ? '1 session' : `${data.sessions.length} sessions`} · reusable library of{' '}
            {data.divisions.length} divisions, {data.people.length} people and {data.libraryCategories.length} categories
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {isSyncing && (
            <Badge
              variant="outline"
              role="status"
              aria-live="polite"
              className="gap-1.5 px-2.5 py-1 text-xs font-normal text-muted-foreground duration-300 animate-in fade-in"
            >
              <Spinner className="size-3" />
              Syncing…
            </Badge>
          )}
          {data.adminOrg.name && (
            <Badge variant="secondary" className="max-w-full gap-1.5 px-2.5 py-1 text-sm">
              <ShieldCheckIcon />
              <span className="truncate">{data.adminOrg.name}</span>
            </Badge>
          )}
        </div>
      </header>

      {session ? <SessionWorkspace data={data} session={session} /> : <NoSessions data={data} />}
    </div>
  )
}

function SessionWorkspace({
  data,
  session,
}: {
  data: AdminDashboardData
  session: NonNullable<AdminDashboardData['selectedSession']>
}) {
  const kpis = [
    {
      label: 'Categories',
      value: session.enabledCategoriesCount,
      detail: `on the ballot · ${session.categoriesCount} attached`,
      icon: AwardIcon,
    },
    {
      label: 'Divisions',
      value: session.divisionsCount,
      detail: `of ${data.divisions.length} in the directory`,
      icon: Building2Icon,
    },
    {
      label: 'Nominees',
      value: data.people.filter((person) => data.sessionDivisionIds.includes(person.divisionId)).length,
      detail: 'people in included divisions',
      icon: UsersIcon,
    },
    {
      label: 'Submitted Ballots',
      value: data.totalSubmissions,
      detail: `of ${data.totalVoters} registered voters`,
      icon: VoteIcon,
    },
  ]

  return (
    <>
      <SessionBar sessions={data.sessions} selectedSession={session} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="gap-2 py-5">
            <CardHeader className="px-4 sm:px-5">
              <CardDescription className="flex items-center justify-between gap-2">
                <span className="truncate">{kpi.label}</span>
                <kpi.icon className="size-4 shrink-0" />
              </CardDescription>
              <CardTitle className="text-3xl font-semibold tabular-nums">{kpi.value}</CardTitle>
            </CardHeader>
            <CardContent className="px-4 text-xs text-muted-foreground sm:px-5">{kpi.detail}</CardContent>
          </Card>
        ))}
      </div>

      <Tabs defaultValue="overview" className="min-w-0 gap-6">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList>
            <TabsTrigger value="sessions">
              <CalendarRangeIcon />
              Sessions
            </TabsTrigger>
            <TabsTrigger value="overview">
              <LayoutDashboardIcon />
              Overview &amp; Reveal
            </TabsTrigger>
            <TabsTrigger value="categories">
              <AwardIcon />
              Categories
            </TabsTrigger>
            <TabsTrigger value="people">
              <UsersIcon />
              Divisions &amp; People
            </TabsTrigger>
            <TabsTrigger value="results">
              <BarChart3Icon />
              Results &amp; Tie-Breakers
              {data.summary.pendingTiebreaksCount > 0 && (
                <Badge variant="destructive" className="ml-1 tabular-nums">
                  {data.summary.pendingTiebreaksCount}
                </Badge>
              )}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="sessions">
          <SessionsTab sessions={data.sessions} selectedSessionId={session.id} />
        </TabsContent>
        <TabsContent value="overview">
          <OverviewTab key={session.id} data={data} session={session} />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab
            key={session.id}
            session={session}
            sessionCategories={data.sessionCategories}
            libraryCategories={data.libraryCategories}
          />
        </TabsContent>
        <TabsContent value="people">
          <DivisionsPeopleTab session={session} divisions={data.divisions} people={data.people} />
        </TabsContent>
        <TabsContent value="results">
          <ResultsTab key={session.id} data={data} session={session} />
        </TabsContent>
      </Tabs>
    </>
  )
}

function NoSessions({ data }: { data: AdminDashboardData }) {
  const createSessionAndOpen = useCreateSession()

  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CalendarRangeIcon />
        </EmptyMedia>
        <EmptyTitle>No sessions yet</EmptyTitle>
        <EmptyDescription>
          Create a session to start collecting nominations. It can reuse every division, person and category in the
          library.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <CreateSessionDialog
          sessions={data.sessions}
          trigger={
            <Button>
              <PlusIcon data-icon="inline-start" />
              Create session
            </Button>
          }
          onCreate={createSessionAndOpen}
        />
      </EmptyContent>
    </Empty>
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
