import { Link, useHydrated } from '@tanstack/react-router'
import {
  CalendarIcon,
  CalendarX2Icon,
  LockIcon,
  LockOpenIcon,
  MonitorPlayIcon,
  SaveIcon,
  TvIcon,
  UsersIcon,
  VoteIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { LocalDateTime } from '@/components/local-date-time'
import type { AdminDashboardData, AdminSession } from '@/lib/app-types'
import { formatDateTime } from '@/lib/format'
import { normalizeResultsAccessMode } from '@/lib/session-access'
import { cn } from '@/lib/utils'
import { updateSession } from '@/server/functions/admin'
import { buildSessionPayload } from './session-utils'
import { useAdminAction } from './use-admin-action'

export function OverviewTab({ data, session }: { data: AdminDashboardData; session: AdminSession }) {
  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
        <SessionDetailsCard key={`${session.id}:${session.updatedAt}`} session={session} />
        <VotingCard session={session} />
        <ParticipationCard data={data} />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <ResultsAccessCard session={session} />
        {session.resultsAccessMode === 'everyone' && <RevealCard session={session} />}
      </div>
    </div>
  )
}

function SessionDetailsCard({ session }: { session: AdminSession }) {
  const { run, isPending } = useAdminAction()
  const [name, setName] = useState(session.name)
  const [subtitle, setSubtitle] = useState(session.subtitle)
  const isDirty = name !== session.name || subtitle !== session.subtitle
  const isValid = name.trim().length > 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Session details</CardTitle>
        <CardDescription>Shown in the header, on the ballot and on the results page.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="session-details-form"
          className={cn('transition-opacity', isPending('details') && 'opacity-60')}
          onSubmit={(event) => {
            event.preventDefault()
            if (!isDirty || !isValid) return
            void run(
              'details',
              () =>
                updateSession({
                  data: buildSessionPayload(session, { name: name.trim(), subtitle: subtitle.trim() }),
                }),
              'Session details saved.',
              { affectsBootstrap: session.isActive },
            )
          }}
        >
          <FieldGroup>
            <Field data-invalid={!isValid || undefined}>
              <FieldLabel htmlFor="session-detail-name">Session name</FieldLabel>
              <Input
                id="session-detail-name"
                value={name}
                maxLength={160}
                aria-invalid={!isValid || undefined}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="session-detail-subtitle">Subtitle</FieldLabel>
              <Textarea
                id="session-detail-subtitle"
                value={subtitle}
                maxLength={400}
                rows={3}
                onChange={(event) => setSubtitle(event.target.value)}
              />
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="justify-end">
        <Button type="submit" form="session-details-form" disabled={!isDirty || !isValid || isPending('details')}>
          {isPending('details') ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
          Save details
        </Button>
      </CardFooter>
    </Card>
  )
}

function VotingCard({ session }: { session: AdminSession }) {
  const { run, isPending } = useAdminAction()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <VoteIcon className="size-4 text-muted-foreground" />
          Voting
        </CardTitle>
        <CardDescription>Closing voting blocks new ballots. Submitted ballots are kept.</CardDescription>
        <CardAction>
          <Badge variant={session.votingOpen ? 'default' : 'outline'}>{session.votingOpen ? 'Open' : 'Closed'}</Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Field orientation="horizontal" className={cn('transition-opacity', isPending('voting') && 'opacity-60')}>
          <Switch
            id="voting-open"
            checked={session.votingOpen}
            disabled={isPending('voting')}
            onCheckedChange={(checked) =>
              void run(
                'voting',
                () => updateSession({ data: buildSessionPayload(session, { votingOpen: checked }) }),
                checked ? 'Voting is open.' : 'Voting is closed.',
                { affectsBootstrap: session.isActive },
              )
            }
          />
          <FieldLabel htmlFor="voting-open">Accept nominations</FieldLabel>
          {isPending('voting') && <Spinner />}
        </Field>
      </CardContent>
    </Card>
  )
}

function ResultsAccessCard({ session }: { session: AdminSession }) {
  const { run, isPending } = useAdminAction()
  const mode = session.resultsAccessMode

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TvIcon className="size-4 text-muted-foreground" />
          Results access
        </CardTitle>
        <CardDescription>Choose who sees the winners for this session.</CardDescription>
        <CardAction>{isPending('access') && <Spinner />}</CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <RadioGroup
          value={mode}
          aria-label="Results access mode"
          disabled={isPending('access')}
          className={cn('transition-opacity', isPending('access') && 'opacity-60')}
          onValueChange={(value) => {
            const next = normalizeResultsAccessMode(value)
            if (next === mode) return
            void run(
              'access',
              () => updateSession({ data: buildSessionPayload(session, { resultsAccessMode: next }) }),
              next === 'big_screen'
                ? 'Results are now presented on the big screen only.'
                : 'Results will be shared with everyone.',
              { affectsBootstrap: session.isActive },
            )
          }}
        >
          <FieldLabel htmlFor="access-everyone">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>
                  <UsersIcon className="size-4" />
                  Everyone
                </FieldTitle>
                <FieldDescription>Voters see the winners on /results once you open or schedule the reveal.</FieldDescription>
              </FieldContent>
              <RadioGroupItem value="everyone" id="access-everyone" />
            </Field>
          </FieldLabel>
          <FieldLabel htmlFor="access-big-screen">
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>
                  <MonitorPlayIcon className="size-4" />
                  Big Screen (Admin Only)
                </FieldTitle>
                <FieldDescription>
                  Only admins can open the results and reveal each award live. Voters see a “presented live” notice.
                </FieldDescription>
              </FieldContent>
              <RadioGroupItem value="big_screen" id="access-big-screen" />
            </Field>
          </FieldLabel>
        </RadioGroup>
        {session.hasResults ? (
          <Button asChild>
            <Link to="/results" search={{ session: session.id, present: true }}>
              <MonitorPlayIcon data-icon="inline-start" />
              Open Big Screen Presentation
            </Link>
          </Button>
        ) : (
          <div className="flex flex-col gap-2">
            <Button disabled>
              <MonitorPlayIcon data-icon="inline-start" />
              Open Big Screen Presentation
            </Button>
            <p className="text-sm text-muted-foreground">
              No nominations submitted yet. Even admins cannot open or present results until at least one ballot is
              submitted.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function RevealCard({ session }: { session: AdminSession }) {
  const action = useAdminAction()
  const { run, isPending, isBusy } = action
  const hydrated = useHydrated()
  const revealAtMs = session.resultsRevealAt ? new Date(session.resultsRevealAt).getTime() : null
  const schedulePassed = revealAtMs !== null && revealAtMs <= Date.now()
  const isOpen = session.isResultsUnlocked
  const hasResults = session.hasResults

  let statusDetail: string
  if (!hasResults) statusDetail = 'No nominations submitted yet. Results stay disabled — even for admins — until at least one ballot is submitted.'
  else if (session.resultsOpen) statusDetail = 'Opened manually. Everyone can see the winners.'
  else if (isOpen) statusDetail = 'Opened by the scheduled reveal time.'
  else if (session.resultsRevealAt) statusDetail = 'Locked until the scheduled reveal time.'
  else statusDetail = 'Locked. Voters see a countdown or a “coming soon” card.'

  return (
    <Card className={isOpen && hasResults ? 'border-primary/50' : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {isOpen && hasResults ? (
            <LockOpenIcon className="size-4 text-primary" />
          ) : (
            <LockIcon className="size-4 text-muted-foreground" />
          )}
          Results reveal
        </CardTitle>
        <CardDescription>{statusDetail}</CardDescription>
        <CardAction>
          <Badge variant={isOpen && hasResults ? 'default' : 'outline'}>
            {!hasResults ? 'No results yet' : isOpen ? 'Unlocked' : 'Locked'}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className={cn('flex flex-col gap-5 transition-opacity', isBusy && 'opacity-60')}>
        {isOpen ? (
          <div className="flex flex-col gap-2">
            <Button
              variant="outline"
              disabled={isBusy}
              onClick={() =>
                void run(
                  'lock',
                  () =>
                    updateSession({
                      data: buildSessionPayload(session, {
                        resultsOpen: false,
                        // A past reveal time would keep results unlocked, so clear it.
                        resultsRevealAt: schedulePassed ? null : session.resultsRevealAt,
                      }),
                    }),
                  schedulePassed ? 'Results locked and the past reveal time was cleared.' : 'Results locked.',
                  { affectsBootstrap: session.isActive },
                )
              }
            >
              {isPending('lock') ? <Spinner data-icon="inline-start" /> : <LockIcon data-icon="inline-start" />}
              Lock Results
            </Button>
            {!hasResults && (
              <p className="text-xs text-muted-foreground">
                Results remain blocked on /results (even for admins) until at least one nomination is submitted.
              </p>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Button
              disabled={isBusy || !hasResults}
              onClick={() =>
                void run(
                  'open',
                  () => updateSession({ data: buildSessionPayload(session, { resultsOpen: true }) }),
                  'Results are now public.',
                  { affectsBootstrap: session.isActive },
                )
              }
            >
              {isPending('open') ? <Spinner data-icon="inline-start" /> : <LockOpenIcon data-icon="inline-start" />}
              Open Results Now
            </Button>
            {!hasResults && (
              <p className="text-xs text-muted-foreground">
                Disabled until at least one nomination is submitted — even admins cannot open empty results.
              </p>
            )}
          </div>
        )}

        <Separator />

        {hydrated ? (
          <ScheduleForm key={`${session.id}:${session.resultsRevealAt ?? 'none'}`} session={session} action={action} />
        ) : (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-full" />
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function toTimeValue(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** Client-only: dates and times are entered in the admin's local time zone. */
function ScheduleForm({
  session,
  action,
}: {
  session: AdminSession
  action: ReturnType<typeof useAdminAction>
}) {
  const { run, isPending, isBusy } = action
  const initial = session.resultsRevealAt ? new Date(session.resultsRevealAt) : null
  const [date, setDate] = useState<Date | undefined>(initial ?? undefined)
  const [time, setTime] = useState(initial ? toTimeValue(initial) : '17:00')
  const [calendarOpen, setCalendarOpen] = useState(false)

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  function combined(): Date | null {
    if (!date) return null
    const [hours, minutes] = time.split(':').map((part) => Number.parseInt(part, 10))
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
    const result = new Date(date)
    result.setHours(hours, minutes, 0, 0)
    return result
  }

  const candidate = combined()
  const isFuture = candidate !== null && candidate.getTime() > Date.now()
  const isUnchanged =
    candidate !== null && initial !== null && Math.abs(candidate.getTime() - initial.getTime()) < 60_000

  return (
    <FieldGroup className="gap-4">
      <Field>
        <FieldLabel>Scheduled reveal</FieldLabel>
        <FieldDescription>
          {initial ? (
            <>
              Currently set for <LocalDateTime value={initial} className="font-medium text-foreground" />.
            </>
          ) : (
            'No reveal time scheduled. Results open automatically at this time.'
          )}
        </FieldDescription>
      </Field>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="justify-start sm:flex-1">
              <CalendarIcon data-icon="inline-start" />
              {date ? formatDateTime(date, { dateStyle: 'medium' }) : 'Pick a date'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={date}
              defaultMonth={date}
              disabled={{ before: today }}
              onSelect={(next) => {
                setDate(next)
                setCalendarOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>
        <Input
          type="time"
          aria-label="Reveal time"
          value={time}
          className="sm:w-32"
          onChange={(event) => setTime(event.target.value)}
        />
      </div>
      {candidate && !isFuture && <p className="text-sm text-destructive">Pick a time in the future.</p>}
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!isFuture || isUnchanged || isBusy}
          onClick={() => {
            if (!candidate) return
            void run(
              'schedule',
              () => updateSession({ data: buildSessionPayload(session, { resultsRevealAt: candidate.toISOString() }) }),
              `Reveal scheduled for ${formatDateTime(candidate)}.`,
              { affectsBootstrap: session.isActive },
            )
          }}
        >
          {isPending('schedule') ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
          Save schedule
        </Button>
        <Button
          variant="ghost"
          disabled={!initial || isBusy}
          onClick={() =>
            void run(
              'clear',
              () => updateSession({ data: buildSessionPayload(session, { resultsRevealAt: null }) }),
              'Scheduled reveal cleared.',
              { affectsBootstrap: session.isActive },
            )
          }
        >
          {isPending('clear') ? <Spinner data-icon="inline-start" /> : <CalendarX2Icon data-icon="inline-start" />}
          Clear schedule
        </Button>
      </div>
    </FieldGroup>
  )
}

function ParticipationCard({ data }: { data: AdminDashboardData }) {
  const rows = data.voterDivisionBreakdown
  const overall = data.totalVoters > 0 ? Math.round((data.totalSubmissions / data.totalVoters) * 100) : 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Voter participation</CardTitle>
        <CardDescription>
          {data.totalSubmissions} of {data.totalVoters} registered voters have submitted ({overall}%).
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Include divisions in this session to track participation.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {rows.map((row) => {
              const percent = row.registeredVoters > 0 ? (row.submittedVoters / row.registeredVoters) * 100 : 0
              return (
                <li key={row.divisionId} className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex min-w-0 items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{row.divisionName}</span>
                    <span className="shrink-0 text-muted-foreground tabular-nums">
                      {row.submittedVoters} / {row.registeredVoters} submitted
                    </span>
                  </div>
                  <Progress value={percent} aria-label={`${row.divisionName} participation`} />
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
