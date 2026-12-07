import { useHydrated } from '@tanstack/react-router'
import {
  CalendarIcon,
  CalendarX2Icon,
  LockIcon,
  LockOpenIcon,
  SaveIcon,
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
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { LocalDateTime } from '@/components/local-date-time'
import type { AdminDashboardData } from '@/lib/app-types'
import { formatDateTime } from '@/lib/format'
import { updateEventSettings } from '@/server/functions/admin'
import { useAdminAction } from './use-admin-action'

type Settings = AdminDashboardData['settings']

type SettingsPayload = Parameters<typeof updateEventSettings>[0]['data']

function buildSettingsPayload(settings: Settings, overrides: Partial<SettingsPayload>): SettingsPayload {
  return {
    eventName: settings.eventName,
    eventSubtitle: settings.eventSubtitle,
    votingOpen: settings.votingOpen,
    resultsOpen: settings.resultsOpen,
    resultsRevealAt: settings.resultsRevealAt,
    ...overrides,
  }
}

export function OverviewTab({ data }: { data: AdminDashboardData }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <EventDetailsCard key={data.settings.updatedAt} settings={data.settings} />
        <VotingCard settings={data.settings} />
      </div>
      <div className="flex flex-col gap-6">
        <RevealCard settings={data.settings} />
        <ParticipationCard data={data} />
      </div>
    </div>
  )
}

function EventDetailsCard({ settings }: { settings: Settings }) {
  const { run, isPending } = useAdminAction()
  const [eventName, setEventName] = useState(settings.eventName)
  const [eventSubtitle, setEventSubtitle] = useState(settings.eventSubtitle)
  const isDirty = eventName !== settings.eventName || eventSubtitle !== settings.eventSubtitle
  const isValid = eventName.trim().length > 0

  return (
    <Card>
      <CardHeader>
        <CardTitle>Event details</CardTitle>
        <CardDescription>Shown in the header, on the ballot and on the results page.</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="event-details-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (!isDirty || !isValid) return
            void run(
              'details',
              () =>
                updateEventSettings({
                  data: buildSettingsPayload(settings, {
                    eventName: eventName.trim(),
                    eventSubtitle: eventSubtitle.trim(),
                  }),
                }),
              'Event details saved.',
            )
          }}
        >
          <FieldGroup>
            <Field data-invalid={!isValid || undefined}>
              <FieldLabel htmlFor="event-name">Event title</FieldLabel>
              <Input
                id="event-name"
                value={eventName}
                maxLength={160}
                aria-invalid={!isValid || undefined}
                onChange={(event) => setEventName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="event-subtitle">Subtitle</FieldLabel>
              <Textarea
                id="event-subtitle"
                value={eventSubtitle}
                maxLength={400}
                rows={3}
                onChange={(event) => setEventSubtitle(event.target.value)}
              />
            </Field>
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="justify-end">
        <Button type="submit" form="event-details-form" disabled={!isDirty || !isValid || isPending('details')}>
          {isPending('details') ? <Spinner data-icon="inline-start" /> : <SaveIcon data-icon="inline-start" />}
          Save details
        </Button>
      </CardFooter>
    </Card>
  )
}

function VotingCard({ settings }: { settings: Settings }) {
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
          <Badge variant={settings.votingOpen ? 'default' : 'outline'}>
            {settings.votingOpen ? 'Open' : 'Closed'}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Field orientation="horizontal">
          <Switch
            id="voting-open"
            checked={settings.votingOpen}
            disabled={isPending('voting')}
            onCheckedChange={(checked) =>
              void run(
                'voting',
                () => updateEventSettings({ data: buildSettingsPayload(settings, { votingOpen: checked }) }),
                checked ? 'Voting is open.' : 'Voting is closed.',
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

function RevealCard({ settings }: { settings: Settings }) {
  const { run, isPending, isBusy } = useAdminAction()
  const hydrated = useHydrated()
  const revealAtMs = settings.resultsRevealAt ? new Date(settings.resultsRevealAt).getTime() : null
  const schedulePassed = revealAtMs !== null && revealAtMs <= Date.now()

  let statusDetail: string
  if (settings.resultsOpen) statusDetail = 'Opened manually. Everyone can see the winners.'
  else if (settings.isResultsOpen) statusDetail = 'Opened by the scheduled reveal time.'
  else if (settings.resultsRevealAt) statusDetail = 'Locked until the scheduled reveal time.'
  else statusDetail = 'Locked. Voters see a countdown or a “coming soon” card.'

  function openNow() {
    void run(
      'open',
      () => updateEventSettings({ data: buildSettingsPayload(settings, { resultsOpen: true }) }),
      'Results are now public.',
    )
  }

  function lock() {
    void run(
      'lock',
      () =>
        updateEventSettings({
          data: buildSettingsPayload(settings, {
            resultsOpen: false,
            // A past reveal time would keep results unlocked, so clear it.
            resultsRevealAt: schedulePassed ? null : settings.resultsRevealAt,
          }),
        }),
      schedulePassed ? 'Results locked and the past reveal time was cleared.' : 'Results locked.',
    )
  }

  return (
    <Card className={settings.isResultsOpen ? 'border-primary/50' : undefined}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {settings.isResultsOpen ? (
            <LockOpenIcon className="size-4 text-primary" />
          ) : (
            <LockIcon className="size-4 text-muted-foreground" />
          )}
          Results reveal
        </CardTitle>
        <CardDescription>{statusDetail}</CardDescription>
        <CardAction>
          <Badge variant={settings.isResultsOpen ? 'default' : 'outline'}>
            {settings.isResultsOpen ? 'Unlocked' : 'Locked'}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {settings.isResultsOpen ? (
          <Button variant="outline" onClick={lock} disabled={isBusy}>
            {isPending('lock') ? <Spinner data-icon="inline-start" /> : <LockIcon data-icon="inline-start" />}
            Lock Results
          </Button>
        ) : (
          <Button onClick={openNow} disabled={isBusy}>
            {isPending('open') ? <Spinner data-icon="inline-start" /> : <LockOpenIcon data-icon="inline-start" />}
            Open Results Now
          </Button>
        )}

        <Separator />

        {hydrated ? (
          <ScheduleForm key={settings.resultsRevealAt ?? 'none'} settings={settings} />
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
function ScheduleForm({ settings }: { settings: Settings }) {
  const { run, isPending, isBusy } = useAdminAction()
  const initial = settings.resultsRevealAt ? new Date(settings.resultsRevealAt) : null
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
              () =>
                updateEventSettings({
                  data: buildSettingsPayload(settings, { resultsRevealAt: candidate.toISOString() }),
                }),
              `Reveal scheduled for ${formatDateTime(candidate)}.`,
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
              () => updateEventSettings({ data: buildSettingsPayload(settings, { resultsRevealAt: null }) }),
              'Scheduled reveal cleared.',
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
          <p className="text-sm text-muted-foreground">Add divisions to track participation.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {rows.map((row) => {
              const percent = row.registeredVoters > 0 ? (row.submittedVoters / row.registeredVoters) * 100 : 0
              return (
                <li key={row.divisionId} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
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
