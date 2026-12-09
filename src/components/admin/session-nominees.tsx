import { Link } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  Building2Icon,
  GitForkIcon,
  LockIcon,
  RadioIcon,
  SearchXIcon,
  Share2Icon,
  UsersIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { PersonAvatar } from '@/components/person-avatar'
import type { AdminDivision, AdminPerson, AdminSessionData } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { canChangeSessionNomineeGroup } from '@/lib/nominee-groups'
import { cn } from '@/lib/utils'
import { duplicateGroupForSession, setSessionNomineeGroup } from '@/server/functions/admin'
import { ForkGroupDialog } from './nominee-group-dialogs'
import { PanelHeader } from './panel-header'
import { useAdminAction } from './use-admin-action'

const NO_GROUP = '__none__'

export function SessionNominees({ data }: { data: AdminSessionData }) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AssignedGroupCard data={data} />
      <RosterPreview data={data} />
    </div>
  )
}

function AssignedGroupCard({ data }: { data: AdminSessionData }) {
  const { session, nomineeGroup } = data
  const { run, isPending, isBusy } = useAdminAction()
  const [forkOpen, setForkOpen] = useState(false)
  const canChange = canChangeSessionNomineeGroup(data.totalVoters)
  const sharedWith = nomineeGroup?.sharedWithSessions ?? []
  const isSwitching = isPending('set-group')

  return (
    <Card className={cn('transition-opacity', (isSwitching || isPending('fork-group')) && 'opacity-60')}>
      <PanelHeader
        title="Assigned Nominee Group"
        description="Voters register to a division in this group and nominate people from it."
        actions={
          nomineeGroup && (
            <>
              {canChange && (
                <Button size="sm" variant="outline" disabled={isBusy} onClick={() => setForkOpen(true)}>
                  {isPending('fork-group') ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <GitForkIcon data-icon="inline-start" />
                  )}
                  Fork group for this session
                </Button>
              )}
              <Button asChild size="sm" variant="secondary">
                <Link to="/admin/nominees/$groupId" params={{ groupId: nomineeGroup.id }}>
                  Manage group
                  <ArrowRightIcon data-icon="inline-end" />
                </Link>
              </Button>
            </>
          )
        }
      />
      <CardContent className="flex flex-col gap-4">
        <Field data-disabled={!canChange || undefined}>
          <FieldLabel htmlFor="session-nominee-group">Nominee Group</FieldLabel>
          <div className="flex items-center gap-2">
            <Select
              value={nomineeGroup?.id ?? NO_GROUP}
              disabled={!canChange || isBusy}
              onValueChange={(value) => {
                const nextId = value === NO_GROUP ? null : value
                const nextName = data.availableNomineeGroups.find((group) => group.id === nextId)?.name
                void run(
                  'set-group',
                  () => setSessionNomineeGroup({ data: { sessionId: session.id, nomineeGroupId: nextId } }),
                  nextName ? `${session.name} now uses “${nextName}”.` : 'Nominee group unassigned.',
                  { affectsBootstrap: session.isActive },
                )
              }}
            >
              <SelectTrigger id="session-nominee-group" className="w-full sm:w-96">
                <SelectValue placeholder="Choose a nominee group" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {data.availableNomineeGroups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      {group.name} · {pluralize(group.divisionsCount, 'division')},{' '}
                      {pluralize(group.peopleCount, 'person', 'people')}
                    </SelectItem>
                  ))}
                  <SelectItem value={NO_GROUP}>No group assigned</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
            {isSwitching && <Spinner />}
          </div>
          {canChange && (
            <FieldDescription>
              You can switch groups until the first voter registers in this session.
            </FieldDescription>
          )}
        </Field>

        {!canChange && (
          <Alert>
            <LockIcon />
            <AlertTitle>Group switching is locked</AlertTitle>
            <AlertDescription>
              {pluralize(data.totalVoters, 'voter has', 'voters have')} already registered to divisions in this group,
              so it can no longer be changed or forked for this session. You can still edit the group&apos;s divisions
              and people.
            </AlertDescription>
          </Alert>
        )}

        {nomineeGroup && sharedWith.length > 0 && (
          <Alert className="border-amber-500/50 bg-amber-500/5">
            <Share2Icon />
            <AlertTitle>
              Shared with {pluralize(sharedWith.length, 'other session')}
            </AlertTitle>
            <AlertDescription className="flex flex-col gap-2">
              <span>
                Edits to “{nomineeGroup.name}” also change the roster in these sessions.
                {canChange && ' Fork the group to give this session its own independent copy.'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {sharedWith.map((other) => (
                  <Badge key={other.id} asChild variant={other.isActive ? 'default' : 'outline'}>
                    <Link to="/admin/sessions/$sessionId" params={{ sessionId: other.id }}>
                      {other.isActive && <RadioIcon />}
                      {other.name}
                    </Link>
                  </Badge>
                ))}
              </div>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>

      {nomineeGroup && (
        <ForkGroupDialog
          open={forkOpen}
          onOpenChange={setForkOpen}
          groupName={nomineeGroup.name}
          sessionName={session.name}
          existingGroupNames={data.availableNomineeGroups.map((group) => group.name)}
          onFork={(values) =>
            run(
              'fork-group',
              () => duplicateGroupForSession({ data: { sessionId: session.id, ...values } }),
              (result) =>
                `Forked into “${result.name}” (${pluralize(result.divisionsCount, 'division')}, ${pluralize(result.peopleCount, 'person', 'people')}).`,
              { affectsBootstrap: session.isActive },
            )
          }
        />
      )}
    </Card>
  )
}

function RosterPreview({ data }: { data: AdminSessionData }) {
  const { nomineeGroup } = data
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()

  if (!nomineeGroup) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon />
          </EmptyMedia>
          <EmptyTitle>No Nominee Group assigned</EmptyTitle>
          <EmptyDescription>
            Pick a group above so voters can register to a division and nominate people.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild variant="outline">
            <Link to="/admin/nominees">Browse Nominee Groups</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  if (data.divisions.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Building2Icon />
          </EmptyMedia>
          <EmptyTitle>“{nomineeGroup.name}” has no divisions yet</EmptyTitle>
          <EmptyDescription>Add divisions and people to the group before voters can register.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/admin/nominees/$groupId" params={{ groupId: nomineeGroup.id }}>
              Add divisions &amp; people
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  const peopleByDivision = new Map<string, AdminPerson[]>()
  for (const person of data.people) {
    const list = peopleByDivision.get(person.divisionId)
    if (list) list.push(person)
    else peopleByDivision.set(person.divisionId, [person])
  }

  const rows = data.divisions.flatMap((division) => {
    const people = peopleByDivision.get(division.id) ?? []
    if (!query || division.name.toLowerCase().includes(query)) return [{ division, people }]
    const matches = people.filter(
      (person) =>
        person.name.toLowerCase().includes(query) || (person.roleTitle ?? '').toLowerCase().includes(query),
    )
    return matches.length > 0 ? [{ division, people: matches }] : []
  })

  return (
    <Card>
      <PanelHeader
        title="Roster"
        description={`${pluralize(data.divisions.length, 'division')} · ${pluralize(data.people.length, 'nominee')} in “${nomineeGroup.name}”`}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link to="/admin/nominees/$groupId" params={{ groupId: nomineeGroup.id }}>
              Edit roster
            </Link>
          </Button>
        }
      />
      <CardContent className="flex flex-col gap-4">
        <Input
          type="search"
          value={search}
          placeholder="Search divisions or people…"
          aria-label="Search roster"
          className="sm:max-w-sm"
          onChange={(event) => setSearch(event.target.value)}
        />
        {rows.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchXIcon />
              </EmptyMedia>
              <EmptyTitle>No matches</EmptyTitle>
              <EmptyDescription>No division or person matches “{search.trim()}”.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="grid min-w-0 gap-3 md:grid-cols-2">
            {rows.map(({ division, people }) => (
              <RosterDivision key={division.id} division={division} people={people} isFiltered={Boolean(query)} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

function RosterDivision({
  division,
  people,
  isFiltered,
}: {
  division: AdminDivision
  people: AdminPerson[]
  isFiltered: boolean
}) {
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-lg border p-4">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate font-medium">{division.name}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {isFiltered && people.length !== division.peopleCount
              ? `${people.length} of ${pluralize(division.peopleCount, 'person', 'people')}`
              : pluralize(division.peopleCount, 'person', 'people')}
          </span>
        </div>
        <Badge variant="outline" className="shrink-0 tabular-nums">
          {division.submittedVoterCount}/{division.voterCount} voters submitted
        </Badge>
      </div>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">No people yet — this division is disabled on the ballot.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {people.map((person) => (
            <li key={person.id}>
              <Badge variant="secondary" className="h-7 max-w-full gap-1.5 pr-2.5 pl-0.5">
                <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} size="sm" className="size-6" />
                <span className="truncate">{person.name}</span>
                {person.roleTitle && (
                  <span className="hidden truncate font-normal text-muted-foreground sm:inline">
                    · {person.roleTitle}
                  </span>
                )}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
