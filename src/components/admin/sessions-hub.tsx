import { Link, useRouterState } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  AwardIcon,
  Building2Icon,
  CalendarRangeIcon,
  CirclePauseIcon,
  CopyIcon,
  HourglassIcon,
  MonitorPlayIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RadioIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UsersIcon,
  VoteIcon,
} from 'lucide-react'
import { useState } from 'react'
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Spinner } from '@/components/ui/spinner'
import type { AdminSessionsHubData, AdminSessionSummary } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import { deleteSession, setActiveSession, updateSession } from '@/server/functions/admin'
import { AdminPageHeader } from './admin-shell'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { useCreateSession } from './session-actions'
import { CreateSessionDialog, EditSessionDialog } from './session-dialogs'
import { buildSessionPayload, resultsStatusLabel } from './session-utils'
import { useAdminAction } from './use-admin-action'

export function SessionsHub({ data }: { data: AdminSessionsHubData }) {
  const create = useCreateSession()
  // The loader already orders the live session first; keep that guarantee here too.
  const sessions = [...data.sessions].sort((a, b) => Number(b.isActive) - Number(a.isActive))

  const newSessionButton = (
    <CreateSessionDialog
      sessions={data.sessions}
      nomineeGroups={data.nomineeGroups}
      trigger={
        <Button>
          <PlusIcon data-icon="inline-start" />
          New session
        </Button>
      }
      onCreate={create}
    />
  )

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminPageHeader
        title="Sessions"
        description="Each session is its own project: a Nominee Group, a ballot of categories, voters and results. Only the live session is visible to voters."
        actions={newSessionButton}
      />

      {sessions.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarRangeIcon />
            </EmptyMedia>
            <EmptyTitle>No sessions yet</EmptyTitle>
            <EmptyDescription>
              Create a session to start collecting nominations. Pick a Nominee Group and reuse the category library.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newSessionButton}</EmptyContent>
        </Empty>
      ) : (
        <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sessions.map((session) => (
            <SessionCard key={session.id} session={session} data={data} onCreate={create} />
          ))}
        </div>
      )}
    </div>
  )
}

function SessionCard({
  session,
  data,
  onCreate,
}: {
  session: AdminSessionSummary
  data: AdminSessionsHubData
  onCreate: ReturnType<typeof useCreateSession>
}) {
  const { run, isPending, isBusy } = useAdminAction()
  const [editOpen, setEditOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const isOpening = useRouterState({
    select: (state) =>
      state.isLoading &&
      state.location.href !== state.resolvedLocation?.href &&
      state.location.pathname.startsWith(`/admin/sessions/${session.id}`),
  })
  const isCardPending =
    isPending('toggle-live') || isPending(`edit-session-${session.id}`) || isPending(`delete-session-${session.id}`)

  return (
    <Card
      className={cn(
        'min-w-0 gap-4 transition-opacity',
        session.isActive && 'border-primary/60 ring-1 ring-primary/30',
        isCardPending && 'opacity-60',
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1.5">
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
          </div>
          <CardTitle className="min-w-0 text-lg leading-snug break-words">
            <Link
              to="/admin/sessions/$sessionId"
              params={{ sessionId: session.id }}
              className="rounded-sm hover:underline focus-visible:underline"
            >
              {session.name}
            </Link>
          </CardTitle>
          {session.subtitle && <CardDescription className="line-clamp-2">{session.subtitle}</CardDescription>}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={`More actions for ${session.name}`}>
              {isCardPending ? <Spinner /> : <MoreHorizontalIcon />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuGroup>
              {session.isActive ? (
                <DropdownMenuItem
                  onSelect={() =>
                    void run(
                      'toggle-live',
                      () => setActiveSession({ data: { id: null } }),
                      'Session deactivated. Voters see no live session.',
                      { affectsBootstrap: true },
                    )
                  }
                >
                  <CirclePauseIcon />
                  Deactivate
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() =>
                    void run(
                      'toggle-live',
                      () => setActiveSession({ data: { id: session.id } }),
                      `“${session.name}” is now live to voters.`,
                      { affectsBootstrap: true },
                    )
                  }
                >
                  <RadioIcon />
                  Make live
                </DropdownMenuItem>
              )}
              {session.hasResults ? (
                <DropdownMenuItem asChild>
                  <Link to="/results" search={{ session: session.id, present: true }}>
                    <MonitorPlayIcon />
                    Present on Big Screen
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
                  <span className="flex items-center gap-2">
                    <MonitorPlayIcon />
                    Present on Big Screen
                  </span>
                  <span className="pl-6 text-xs">No results yet — no ballots submitted.</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => setDuplicateOpen(true)}>
                <CopyIcon />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <PencilIcon />
                Edit name &amp; subtitle
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>

      <CardContent className="flex min-w-0 flex-col gap-4">
        {session.nomineeGroupId && session.nomineeGroupName ? (
          <Badge asChild variant="secondary" className="max-w-full">
            <Link to="/admin/nominees/$groupId" params={{ groupId: session.nomineeGroupId }}>
              <UsersIcon />
              <span className="truncate">{session.nomineeGroupName}</span>
            </Link>
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="max-w-full border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-400"
          >
            <TriangleAlertIcon />
            <span className="truncate">No Nominee Group assigned</span>
          </Badge>
        )}

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Kpi
            icon={AwardIcon}
            label="Categories"
            value={`${session.enabledCategoriesCount}/${session.categoriesCount}`}
            detail="on ballot"
          />
          <Kpi
            icon={Building2Icon}
            label="Nominees"
            value={String(session.nomineesCount)}
            detail={pluralize(session.divisionsCount, 'division')}
          />
          <Kpi
            icon={VoteIcon}
            label="Submitted"
            value={`${session.submissionsCount}/${session.votersCount}`}
            detail="voters"
          />
          {session.pendingTiebreaksCount > 0 && (
            <div className="flex items-end">
              <Badge variant="destructive">
                <HourglassIcon />
                {pluralize(session.pendingTiebreaksCount, 'tie-break')} pending
              </Badge>
            </div>
          )}
        </dl>
      </CardContent>

      <CardFooter className="mt-auto">
        <Button asChild variant={session.isActive ? 'default' : 'secondary'} className={cn('w-full', isOpening && 'opacity-60')}>
          <Link to="/admin/sessions/$sessionId" params={{ sessionId: session.id }}>
            {isOpening ? <Spinner data-icon="inline-start" /> : null}
            Open workspace
            {!isOpening && <ArrowRightIcon data-icon="inline-end" />}
          </Link>
        </Button>
      </CardFooter>

      {/* Dialogs live outside the menu so closing the menu does not unmount them. */}
      <EditSessionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        session={session}
        onSave={(values) =>
          run(
            `edit-session-${session.id}`,
            () => updateSession({ data: buildSessionPayload(session, values) }),
            'Session updated.',
            { affectsBootstrap: session.isActive },
          )
        }
      />
      <CreateSessionDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        sessions={data.sessions}
        nomineeGroups={data.nomineeGroups}
        copyFromSessionId={session.id}
        onCreate={onCreate}
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${session.name}”?`}
        description={
          <>
            This deletes the session&apos;s ballot setup, {pluralize(session.votersCount, 'registered voter')} and{' '}
            {pluralize(session.submissionsCount, 'submitted ballot')}.{' '}
            {session.isActive && 'Voters will see no live session until you make another one live. '}
            Nominee Groups and library categories are kept. This cannot be undone.
          </>
        }
        onConfirm={() =>
          run(
            `delete-session-${session.id}`,
            () => deleteSession({ data: { id: session.id } }),
            'Session deleted.',
            { affectsBootstrap: session.isActive },
          )
        }
      />
    </Card>
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: typeof AwardIcon
  label: string
  value: string
  detail: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5 shrink-0" />
        {label}
      </dt>
      <dd className="flex min-w-0 items-baseline gap-1.5">
        <span className="text-lg font-semibold tabular-nums">{value}</span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </dd>
    </div>
  )
}
