import {
  ArrowDownIcon,
  ArrowUpIcon,
  Building2Icon,
  ListPlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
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
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PersonAvatar } from '@/components/person-avatar'
import type { AdminDivision, AdminPerson } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  bulkCreatePeople,
  createDivision,
  createPerson,
  deleteDivision,
  deletePerson,
  reorderDivisions,
  updateDivision,
  updatePerson,
} from '@/server/functions/admin'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { BulkAddPeopleDialog, DivisionDialog, PersonDialog } from './people-dialogs'
import { useAdminAction } from './use-admin-action'

export function DivisionsPeopleTab({
  divisions,
  people,
}: {
  divisions: AdminDivision[]
  people: AdminPerson[]
}) {
  const [selectedId, setSelectedId] = useState<string | null>(divisions[0]?.id ?? null)
  // Fall back to the first division if the selected one was deleted.
  const selectedDivision = divisions.find((division) => division.id === selectedId) ?? divisions[0] ?? null
  const divisionPeople = selectedDivision
    ? people.filter((person) => person.divisionId === selectedDivision.id)
    : []

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <DivisionsPanel
        divisions={divisions}
        selectedId={selectedDivision?.id ?? null}
        onSelect={setSelectedId}
        onCreated={(id) => setSelectedId(id)}
      />
      <PeoplePanel division={selectedDivision} divisions={divisions} people={divisionPeople} />
    </div>
  )
}

function DivisionsPanel({
  divisions,
  selectedId,
  onSelect,
  onCreated,
}: {
  divisions: AdminDivision[]
  selectedId: string | null
  onSelect: (id: string) => void
  onCreated: (id: string) => void
}) {
  const { run, isBusy } = useAdminAction()

  function move(index: number, offset: -1 | 1) {
    const target = index + offset
    if (target < 0 || target >= divisions.length) return
    const orderedIds = divisions.map((division) => division.id)
    ;[orderedIds[index], orderedIds[target]] = [orderedIds[target], orderedIds[index]]
    void run('reorder', () => reorderDivisions({ data: { orderedIds } }))
  }

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>Divisions</CardTitle>
        <CardDescription>{pluralize(divisions.length, 'division')}</CardDescription>
        <CardAction>
          <DivisionDialog
            trigger={
              <Button size="sm" variant="outline">
                <PlusIcon data-icon="inline-start" />
                Add
              </Button>
            }
            onSave={async (values) => {
              let createdId: string | null = null
              const ok = await run(
                'create-division',
                async () => {
                  const created = await createDivision({ data: values })
                  createdId = created.id
                  return created
                },
                `Added “${values.name}”.`,
              )
              if (ok && createdId) onCreated(createdId)
              return ok
            }}
          />
        </CardAction>
      </CardHeader>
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
          <ScrollArea className="max-h-[32rem]">
            <ul className="flex flex-col gap-1 pr-2">
              {divisions.map((division, index) => (
                <DivisionRow
                  key={division.id}
                  division={division}
                  isSelected={division.id === selectedId}
                  canMoveUp={index > 0}
                  canMoveDown={index < divisions.length - 1}
                  isBusy={isBusy}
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
  division,
  isSelected,
  canMoveUp,
  canMoveDown,
  isBusy,
  onSelect,
  onMove,
  run,
}: {
  division: AdminDivision
  isSelected: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  isBusy: boolean
  onSelect: () => void
  onMove: (offset: -1 | 1) => void
  run: ReturnType<typeof useAdminAction>['run']
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <li className="flex items-center gap-1">
      <Button
        variant={isSelected ? 'secondary' : 'ghost'}
        className={cn('h-auto min-w-0 flex-1 justify-between gap-2 py-2', isSelected && 'font-semibold')}
        aria-current={isSelected ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className="truncate">{division.name}</span>
        <Badge variant="outline" className="tabular-nums">
          <UsersIcon />
          {division.peopleCount}
        </Badge>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${division.name}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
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
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2Icon />
              Delete
            </DropdownMenuItem>
          </DropdownMenuGroup>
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
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${division.name}”?`}
        description={
          <>
            This also deletes the {pluralize(division.peopleCount, 'person', 'people')} in it and any votes they
            received. It is blocked while voters are registered to this division ({division.voterCount} now).
          </>
        }
        onConfirm={() =>
          run(
            `delete-division-${division.id}`,
            () => deleteDivision({ data: { id: division.id } }),
            'Division deleted.',
          )
        }
      />
    </li>
  )
}

function PeoplePanel({
  division,
  divisions,
  people,
}: {
  division: AdminDivision | null
  divisions: AdminDivision[]
  people: AdminPerson[]
}) {
  const { run } = useAdminAction()

  if (!division) {
    return (
      <Card>
        <CardContent>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>Pick a division</EmptyTitle>
              <EmptyDescription>Add a division first, then add the people in it.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    )
  }

  const addPersonButton = (
    <PersonDialog
      defaultDivisionId={division.id}
      divisions={divisions}
      trigger={
        <Button size="sm">
          <UserPlusIcon data-icon="inline-start" />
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
        <Button size="sm" variant="outline">
          <ListPlusIcon data-icon="inline-start" />
          Bulk add
        </Button>
      }
      onSave={(names) =>
        run(
          'bulk-add',
          () => bulkCreatePeople({ data: { divisionId: division.id, names } }),
          (result) =>
            result.skippedCount > 0
              ? `Added ${pluralize(result.createdCount, 'person', 'people')}, skipped ${result.skippedCount} duplicate${result.skippedCount === 1 ? '' : 's'}.`
              : `Added ${pluralize(result.createdCount, 'person', 'people')}.`,
        )
      }
    />
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{division.name}</CardTitle>
        <CardDescription>
          {pluralize(people.length, 'person', 'people')} · {division.submittedVoterCount} of {division.voterCount}{' '}
          registered voters submitted
        </CardDescription>
        <CardAction className="flex gap-2">
          {bulkAddButton}
          {addPersonButton}
        </CardAction>
      </CardHeader>
      <CardContent>
        {people.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <UsersIcon />
              </EmptyMedia>
              <EmptyTitle>No one here yet</EmptyTitle>
              <EmptyDescription>Divisions without people are disabled on the ballot.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <div className="flex gap-2">
                {bulkAddButton}
                {addPersonButton}
              </div>
            </EmptyContent>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="w-24 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((person) => (
                <TableRow key={person.id}>
                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} size="sm" />
                      <span className="font-medium">{person.name}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{person.roleTitle ?? '—'}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-0.5">
                      <PersonDialog
                        person={person}
                        defaultDivisionId={division.id}
                        divisions={divisions}
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${person.name}`}>
                            <PencilIcon />
                          </Button>
                        }
                        onSave={(values) =>
                          run(
                            `edit-person-${person.id}`,
                            () => updatePerson({ data: { id: person.id, ...values } }),
                            values.divisionId !== person.divisionId
                              ? `${values.name} moved to ${divisions.find((item) => item.id === values.divisionId)?.name ?? 'another division'}.`
                              : 'Person updated.',
                          )
                        }
                      />
                      <ConfirmDeleteDialog
                        title={`Remove ${person.name}?`}
                        description="Any nominations this person received are deleted too. This cannot be undone."
                        confirmLabel="Remove"
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${person.name}`}>
                            <Trash2Icon />
                          </Button>
                        }
                        onConfirm={() =>
                          run(
                            `delete-person-${person.id}`,
                            () => deletePerson({ data: { id: person.id } }),
                            `${person.name} removed.`,
                          )
                        }
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
