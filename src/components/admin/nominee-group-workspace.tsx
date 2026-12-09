import { Link, useNavigate } from '@tanstack/react-router'
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpIcon,
  Building2Icon,
  CopyIcon,
  ListPlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RadioIcon,
  SearchXIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
  VoteIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Spinner } from '@/components/ui/spinner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { PersonAvatar } from '@/components/person-avatar'
import type { AdminNomineeGroupData, AdminNomineeGroupDivision, AdminNomineeGroupPerson } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { canDeleteNomineeGroup } from '@/lib/nominee-groups'
import { moveItem } from '@/lib/session-access'
import { cn } from '@/lib/utils'
import {
  bulkCreatePeople,
  createDivision,
  createPerson,
  deleteDivision,
  deleteNomineeGroup,
  deletePerson,
  duplicateDivisionToGroup,
  duplicatePersonToDivision,
  reorderDivisions,
  updateDivision,
  updateNomineeGroup,
  updatePerson,
} from '@/server/functions/admin'
import { AdminBreadcrumb } from './admin-shell'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import {
  DuplicateDivisionDialog,
  DuplicatePersonDialog,
  NomineeGroupDialog,
} from './nominee-group-dialogs'
import { useCreateNomineeGroup } from './nominees-hub'
import { PanelHeader } from './panel-header'
import { BulkAddPeopleDialog, DivisionDialog, PersonDialog } from './people-dialogs'
import { useAdminAction } from './use-admin-action'

type Run = ReturnType<typeof useAdminAction>['run']

export function NomineeGroupNotFound() {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminBreadcrumb section={{ label: 'Nominees', to: '/admin/nominees' }} current="Not found" />
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchXIcon />
          </EmptyMedia>
          <EmptyTitle>Nominee group not found</EmptyTitle>
          <EmptyDescription>It may have been deleted, or the link is incorrect.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button asChild>
            <Link to="/admin/nominees">
              <ArrowLeftIcon data-icon="inline-start" />
              Back to Nominees
            </Link>
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  )
}

export function NomineeGroupWorkspace({ data }: { data: AdminNomineeGroupData }) {
  const [selectedId, setSelectedId] = useState<string | null>(data.divisions[0]?.id ?? null)
  // Fall back to the first division if the selected one was deleted.
  const selectedDivision = data.divisions.find((division) => division.id === selectedId) ?? data.divisions[0] ?? null

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminBreadcrumb section={{ label: 'Nominees', to: '/admin/nominees' }} current={data.group.name} />
      <GroupHeader data={data} />
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <DivisionsPanel data={data} selectedId={selectedDivision?.id ?? null} onSelect={setSelectedId} />
        <PeoplePanel data={data} division={selectedDivision} />
      </div>
    </div>
  )
}

function GroupHeader({ data }: { data: AdminNomineeGroupData }) {
  const navigate = useNavigate()
  const { run, isPending, isBusy } = useAdminAction()
  const createGroup = useCreateNomineeGroup()
  const [editOpen, setEditOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const { group } = data
  const canDelete = canDeleteNomineeGroup(group.sessions.length)
  const peopleCount = data.people.length
  const groupOptions = data.allGroups.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.id === group.id ? group.description : null,
    divisionsCount: item.divisions.length,
  }))

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="flex min-w-0 flex-col gap-2">
        <h2 className="text-2xl font-semibold tracking-tight break-words">{group.name}</h2>
        {group.description && <p className="max-w-2xl text-muted-foreground">{group.description}</p>}
        <p className="text-sm text-muted-foreground tabular-nums">
          {pluralize(data.divisions.length, 'division')} · {pluralize(peopleCount, 'person', 'people')}
        </p>
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {group.sessions.length === 0 ? (
            <Badge variant="outline">Not used by any session</Badge>
          ) : (
            <>
              <span className="text-xs text-muted-foreground">Used in</span>
              {group.sessions.map((session) => (
                <Badge key={session.id} asChild variant={session.isActive ? 'default' : 'outline'} className="max-w-full">
                  <Link to="/admin/sessions/$sessionId" params={{ sessionId: session.id }}>
                    {session.isActive && <RadioIcon />}
                    <span className="truncate">{session.name}</span>
                  </Link>
                </Badge>
              ))}
            </>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={isBusy} onClick={() => setDuplicateOpen(true)}>
          <CopyIcon data-icon="inline-start" />
          Duplicate group
        </Button>
        <Button variant="outline" size="sm" disabled={isBusy} onClick={() => setEditOpen(true)}>
          {isPending('edit-group') ? <Spinner data-icon="inline-start" /> : <PencilIcon data-icon="inline-start" />}
          Edit
        </Button>
        {canDelete ? (
          <ConfirmDeleteDialog
            title={`Delete “${group.name}”?`}
            description={`This deletes its ${pluralize(data.divisions.length, 'division')} and ${pluralize(peopleCount, 'person', 'people')}. No session uses this group. This cannot be undone.`}
            trigger={
              <Button variant="outline" size="sm" disabled={isBusy} className="text-destructive">
                <Trash2Icon data-icon="inline-start" />
                Delete
              </Button>
            }
            onConfirm={() =>
              run(
                'delete-group',
                async () => {
                  const result = await deleteNomineeGroup({ data: { id: group.id } })
                  await navigate({ to: '/admin/nominees' })
                  return result
                },
                `Deleted “${group.name}”.`,
              )
            }
          />
        ) : (
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={0} className="inline-flex cursor-not-allowed">
                <Button variant="outline" size="sm" disabled>
                  <Trash2Icon data-icon="inline-start" />
                  Delete
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent className="max-w-xs text-center">
              Used by {pluralize(group.sessions.length, 'session')}. Assign those sessions another group before
              deleting this one.
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      <NomineeGroupDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        group={group}
        groups={groupOptions}
        onSave={(values) =>
          run(
            'edit-group',
            () => updateNomineeGroup({ data: { id: group.id, name: values.name, description: values.description } }),
            'Nominee group updated.',
          )
        }
      />
      <NomineeGroupDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        copyFromGroupId={group.id}
        groups={groupOptions}
        onSave={createGroup}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Divisions
// ---------------------------------------------------------------------------

function DivisionsPanel({
  data,
  selectedId,
  onSelect,
}: {
  data: AdminNomineeGroupData
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const { run, pendingKey, isBusy, isPending } = useAdminAction()
  const { divisions } = data
  const isReordering = pendingKey?.startsWith('reorder-') === true

  function move(index: number, offset: -1 | 1) {
    const division = divisions[index]
    if (!division) return
    const orderedIds = moveItem(
      divisions.map((item) => item.id),
      index,
      offset,
    )
    void run(`reorder-${division.id}`, () => reorderDivisions({ data: { groupId: data.group.id, orderedIds } }))
  }

  return (
    <Card className="gap-4">
      <PanelHeader
        title="Divisions"
        description={`${pluralize(divisions.length, 'division')} in ${data.group.name}. Voters pick one as their home division.`}
        actions={
          <DivisionDialog
            trigger={
              <Button size="sm" variant="outline" disabled={isBusy}>
                {isPending('create-division') ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <PlusIcon data-icon="inline-start" />
                )}
                Add division
              </Button>
            }
            onSave={async (values) => {
              let createdId: string | null = null
              const ok = await run(
                'create-division',
                async () => {
                  const created = await createDivision({ data: { ...values, groupId: data.group.id } })
                  createdId = created.id
                  return created
                },
                `Added “${values.name}”.`,
              )
              if (ok && createdId) onSelect(createdId)
              return ok
            }}
          />
        }
      />
      <CardContent className="px-3">
        {divisions.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Building2Icon />
              </EmptyMedia>
              <EmptyTitle>No divisions</EmptyTitle>
              <EmptyDescription>Add the teams people belong to.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="max-h-[36rem]">
            <ul className={cn('flex flex-col gap-1 pr-2 transition-opacity', isReordering && 'opacity-60')}>
              {divisions.map((division, index) => (
                <DivisionRow
                  key={division.id}
                  data={data}
                  division={division}
                  isSelected={division.id === selectedId}
                  canMoveUp={index > 0}
                  canMoveDown={index < divisions.length - 1}
                  isBusy={isBusy}
                  isPending={isPending}
                  onSelect={() => onSelect(division.id)}
                  onMove={(offset) => move(index, offset)}
                  run={run}
                />
              ))}
            </ul>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  )
}

function DivisionRow({
  data,
  division,
  isSelected,
  canMoveUp,
  canMoveDown,
  isBusy,
  isPending,
  onSelect,
  onMove,
  run,
}: {
  data: AdminNomineeGroupData
  division: AdminNomineeGroupDivision
  isSelected: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  isBusy: boolean
  isPending: (key: string) => boolean
  onSelect: () => void
  onMove: (offset: -1 | 1) => void
  run: Run
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const isRowPending =
    isPending(`edit-division-${division.id}`) ||
    isPending(`duplicate-division-${division.id}`) ||
    isPending(`delete-division-${division.id}`) ||
    isPending(`reorder-${division.id}`)
  const isLocked = division.voterCount > 0

  return (
    <li className={cn('flex min-w-0 items-center gap-1 transition-opacity', isRowPending && 'opacity-60')}>
      <Button
        variant={isSelected ? 'secondary' : 'ghost'}
        className={cn('h-auto min-w-0 flex-1 justify-between gap-2 py-2', isSelected && 'font-semibold')}
        aria-current={isSelected ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className="truncate">{division.name}</span>
        <span className="flex shrink-0 items-center gap-1">
          {division.voterCount > 0 && (
            <Badge variant="secondary" className="tabular-nums" title="Registered voters across sessions">
              <VoteIcon />
              {division.voterCount}
            </Badge>
          )}
          <Badge variant="outline" className="tabular-nums">
            <UsersIcon />
            {division.peopleCount}
          </Badge>
        </span>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={`Actions for ${division.name}`}>
            {isRowPending ? <Spinner /> : <MoreHorizontalIcon />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={!canMoveUp || isBusy} onSelect={() => onMove(-1)}>
              <ArrowUpIcon />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canMoveDown || isBusy} onSelect={() => onMove(1)}>
              <ArrowDownIcon />
              Move down
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <PencilIcon />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDuplicateOpen(true)}>
              <CopyIcon />
              Duplicate to group…
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {isLocked ? (
            <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
              <span className="flex items-center gap-2">
                <Trash2Icon />
                Delete
              </span>
              <span className="pl-6 text-xs">
                {pluralize(division.voterCount, 'voter')} registered here — it cannot be deleted.
              </span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Dialogs live outside the menu so closing the menu does not unmount them. */}
      <DivisionDialog
        division={division}
        open={editOpen}
        onOpenChange={setEditOpen}
        onSave={(values) =>
          run(
            `edit-division-${division.id}`,
            () => updateDivision({ data: { id: division.id, ...values } }),
            'Division updated.',
          )
        }
      />
      <DuplicateDivisionDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        division={division}
        currentGroupId={data.group.id}
        allGroups={data.allGroups}
        onDuplicate={(values) =>
          run(
            `duplicate-division-${division.id}`,
            () =>
              duplicateDivisionToGroup({
                data: {
                  sourceDivisionId: division.id,
                  targetGroupId: values.targetGroupId,
                  newName: values.newName,
                  mergeIfExists: values.mergeIfExists,
                },
              }),
            (result) => {
              const groupName = data.allGroups.find((group) => group.id === result.targetGroupId)?.name ?? 'the group'
              const skipped =
                result.skippedPeopleCount > 0 ? `, skipped ${pluralize(result.skippedPeopleCount, 'duplicate')}` : ''
              return result.createdDivision
                ? `Copied “${result.divisionName}” with ${pluralize(result.copiedPeopleCount, 'person', 'people')} to ${groupName}.`
                : `Merged ${pluralize(result.copiedPeopleCount, 'person', 'people')} into “${result.divisionName}” in ${groupName}${skipped}.`
            },
          )
        }
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${division.name}”?`}
        description={
          <>
            This deletes the {pluralize(division.peopleCount, 'person', 'people')} in it, along with any nominations
            they received in sessions using {data.group.name}. Deleting is blocked while voters are registered to it.
            This cannot be undone.
          </>
        }
        onConfirm={() =>
          run(`delete-division-${division.id}`, () => deleteDivision({ data: { id: division.id } }), 'Division deleted.')
        }
      />
    </li>
  )
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

function matchesQuery(person: AdminNomineeGroupPerson, query: string): boolean {
  if (!query) return true
  return (
    person.name.toLowerCase().includes(query) ||
    (person.roleTitle ?? '').toLowerCase().includes(query) ||
    person.divisionName.toLowerCase().includes(query)
  )
}

function PeoplePanel({
  data,
  division,
}: {
  data: AdminNomineeGroupData
  division: AdminNomineeGroupDivision | null
}) {
  const { run, isPending, isBusy } = useAdminAction()
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  // A search spans the whole group; otherwise show the selected division.
  const people = query
    ? data.people.filter((person) => matchesQuery(person, query))
    : division
      ? data.people.filter((person) => person.divisionId === division.id)
      : []

  if (!division) {
    return (
      <Card>
        <CardContent>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>Add a division first</EmptyTitle>
              <EmptyDescription>People always belong to a division in this group.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    )
  }

  const addPersonButton = (
    <PersonDialog
      defaultDivisionId={division.id}
      divisions={data.divisions}
      trigger={
        <Button size="sm" disabled={isBusy}>
          {isPending('create-person') ? <Spinner data-icon="inline-start" /> : <UserPlusIcon data-icon="inline-start" />}
          Add person
        </Button>
      }
      onSave={(values) => run('create-person', () => createPerson({ data: values }), `Added ${values.name}.`)}
    />
  )

  const bulkAddButton = (
    <BulkAddPeopleDialog
      divisionName={division.name}
      trigger={
        <Button size="sm" variant="outline" disabled={isBusy}>
          {isPending('bulk-add') ? <Spinner data-icon="inline-start" /> : <ListPlusIcon data-icon="inline-start" />}
          Bulk add
        </Button>
      }
      onSave={(names) =>
        run(
          'bulk-add',
          () => bulkCreatePeople({ data: { divisionId: division.id, names } }),
          (result) =>
            result.skippedCount > 0
              ? `Added ${pluralize(result.createdCount, 'person', 'people')}, skipped ${pluralize(result.skippedCount, 'duplicate')}.`
              : `Added ${pluralize(result.createdCount, 'person', 'people')}.`,
        )
      }
    />
  )

  return (
    <Card>
      <PanelHeader
        title={query ? `Search results in ${data.group.name}` : division.name}
        description={
          query
            ? `${pluralize(people.length, 'match', 'matches')} across every division in this group.`
            : `${pluralize(division.peopleCount, 'person', 'people')} · ${pluralize(division.voterCount, 'registered voter')} across sessions`
        }
        actions={
          <>
            {bulkAddButton}
            {addPersonButton}
          </>
        }
      />
      <CardContent className="flex flex-col gap-4">
        <Input
          type="search"
          value={search}
          placeholder={`Search people in ${data.group.name} by name, role or division…`}
          aria-label="Search people"
          onChange={(event) => setSearch(event.target.value)}
        />
        {people.length === 0 ? (
          query ? (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>No matches</EmptyTitle>
                <EmptyDescription>No one in this group matches “{search.trim()}”.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Empty className="border">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersIcon />
                </EmptyMedia>
                <EmptyTitle>No one here yet</EmptyTitle>
                <EmptyDescription>Divisions without people are disabled on the ballot.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <div className="flex flex-wrap justify-center gap-2">
                  {bulkAddButton}
                  {addPersonButton}
                </div>
              </EmptyContent>
            </Empty>
          )
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">{query ? 'Division' : 'Role'}</TableHead>
                <TableHead className="w-14 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((person) => (
                <PersonRow key={person.id} data={data} person={person} showDivision={Boolean(query)} />
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

function PersonRow({
  data,
  person,
  showDivision,
}: {
  data: AdminNomineeGroupData
  person: AdminNomineeGroupPerson
  showDivision: boolean
}) {
  const { run, isPending, isBusy } = useAdminAction()
  const [editOpen, setEditOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const isRowPending =
    isPending(`edit-person-${person.id}`) ||
    isPending(`duplicate-person-${person.id}`) ||
    isPending(`delete-person-${person.id}`)

  return (
    <TableRow className={cn('transition-opacity', isRowPending && 'opacity-60')}>
      <TableCell className="max-w-0 sm:max-w-none">
        <div className="flex min-w-0 items-center gap-2.5">
          <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} size="sm" />
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{person.name}</span>
            <span className="truncate text-xs text-muted-foreground sm:hidden">
              {showDivision ? person.divisionName : (person.roleTitle ?? '')}
            </span>
          </div>
        </div>
      </TableCell>
      <TableCell className="hidden text-muted-foreground sm:table-cell">
        {showDivision ? person.divisionName : (person.roleTitle ?? '—')}
      </TableCell>
      <TableCell>
        <div className="flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={`Actions for ${person.name}`}>
                {isRowPending ? <Spinner /> : <MoreHorizontalIcon />}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                  <PencilIcon />
                  Edit / move
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setDuplicateOpen(true)}>
                  <CopyIcon />
                  Duplicate to group…
                </DropdownMenuItem>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2Icon />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <PersonDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          person={person}
          defaultDivisionId={person.divisionId}
          divisions={data.divisions}
          onSave={(values) =>
            run(
              `edit-person-${person.id}`,
              () => updatePerson({ data: { id: person.id, ...values } }),
              values.divisionId !== person.divisionId
                ? `${values.name} moved to ${data.divisions.find((item) => item.id === values.divisionId)?.name ?? 'another division'}.`
                : 'Person updated.',
            )
          }
        />
        <DuplicatePersonDialog
          open={duplicateOpen}
          onOpenChange={setDuplicateOpen}
          person={person}
          currentGroupId={data.group.id}
          allGroups={data.allGroups}
          onDuplicate={(targetDivisionId) =>
            run(
              `duplicate-person-${person.id}`,
              () => duplicatePersonToDivision({ data: { sourcePersonId: person.id, targetDivisionId } }),
              () => {
                const target = data.allGroups
                  .flatMap((group) => group.divisions.map((division) => ({ group, division })))
                  .find((entry) => entry.division.id === targetDivisionId)
                return target
                  ? `Copied ${person.name} to ${target.division.name} (${target.group.name}).`
                  : `Copied ${person.name}.`
              },
            )
          }
        />
        <ConfirmDeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title={`Delete ${person.name}?`}
          description={`This removes them from ${data.group.name} and every session using it. Nominations they received are deleted too. Copies in other groups are kept. This cannot be undone.`}
          onConfirm={() =>
            run(`delete-person-${person.id}`, () => deletePerson({ data: { id: person.id } }), `${person.name} deleted.`)
          }
        />
      </TableCell>
    </TableRow>
  )
}
