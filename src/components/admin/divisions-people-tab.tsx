import {
  ArrowDownIcon,
  ArrowUpIcon,
  Building2Icon,
  CheckCheckIcon,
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
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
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
import {
  patchDeleteDivision,
  patchDeletePerson,
  patchDivisionsIncluded,
  patchInsertDivision,
  patchInsertPeople,
  patchReorderDivisions,
  patchUpdateDivision,
  patchUpdatePerson,
} from '@/lib/admin-optimistic-updates'
import type { AdminDivision, AdminPerson, AdminSession } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { moveItem } from '@/lib/session-access'
import { cn } from '@/lib/utils'
import {
  bulkCreatePeople,
  createDivision,
  createPerson,
  deleteDivision,
  deletePerson,
  reorderDivisions,
  setSessionDivisions,
  toggleDivisionInSession,
  updateDivision,
  updatePerson,
} from '@/server/functions/admin'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { PanelHeader } from './panel-header'
import { BulkAddPeopleDialog, DivisionDialog, PersonDialog } from './people-dialogs'
import { useAdminAction } from './use-admin-action'

export function DivisionsPeopleTab({
  session,
  divisions,
  people,
}: {
  session: AdminSession
  divisions: AdminDivision[]
  people: AdminPerson[]
}) {
  const [selectedId, setSelectedId] = useState<string | null>(divisions[0]?.id ?? null)
  // Fall back to the first division if the selected one was deleted.
  const selectedDivision = divisions.find((division) => division.id === selectedId) ?? divisions[0] ?? null
  const divisionPeople = selectedDivision ? people.filter((person) => person.divisionId === selectedDivision.id) : []

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <DivisionsPanel
        session={session}
        divisions={divisions}
        selectedId={selectedDivision?.id ?? null}
        onSelect={setSelectedId}
      />
      <PeoplePanel session={session} division={selectedDivision} divisions={divisions} people={divisionPeople} />
    </div>
  )
}

function DivisionsPanel({
  session,
  divisions,
  selectedId,
  onSelect,
}: {
  session: AdminSession
  divisions: AdminDivision[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const { mutate, fire } = useAdminAction()
  const includedCount = divisions.filter((division) => division.inSelectedSession).length
  const allIncluded = divisions.length > 0 && includedCount === divisions.length

  function move(index: number, offset: -1 | 1) {
    const orderedIds = moveItem(
      divisions.map((division) => division.id),
      index,
      offset,
    )
    void mutate({
      key: 'reorder-divisions',
      action: () => reorderDivisions({ data: { orderedIds } }),
      optimistic: patchReorderDivisions(orderedIds),
      // One request at a time, newest order wins: an older response can never revert a newer click.
      queueKey: 'reorder-divisions',
      coalesce: true,
    })
  }

  return (
    <Card className="gap-4">
      <PanelHeader
        title="Divisions"
        description={
          <>
            {pluralize(divisions.length, 'division')} in the directory · {includedCount} included in {session.name}
          </>
        }
        actions={
          <>
            {!allIncluded && divisions.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  const divisionIds = divisions.map((division) => division.id)
                  void mutate({
                    key: 'include-all',
                    action: () => setSessionDivisions({ data: { sessionId: session.id, divisionIds } }),
                    optimistic: patchDivisionsIncluded(session.id, divisionIds, true),
                    queueKey: `session-divisions:${session.id}`,
                    success: `Every division is included in ${session.name}.`,
                  })
                }}
              >
                <CheckCheckIcon data-icon="inline-start" />
                Include all
              </Button>
            )}
            <DivisionDialog
              trigger={
                <Button size="sm" variant="outline">
                  <PlusIcon data-icon="inline-start" />
                  Add
                </Button>
              }
              onSave={(values) =>
                mutate({
                  key: 'create-division',
                  action: () => createDivision({ data: { ...values, attachToSessionId: session.id } }),
                  onResult: (created) => patchInsertDivision(created, session.id),
                  success: `Added “${values.name}” and included it in ${session.name}.`,
                  onSuccess: (created) => onSelect(created.id),
                })
              }
            />
          </>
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
          <ScrollArea className="max-h-[32rem]">
            <ul className="flex flex-col gap-1 pr-2">
              {divisions.map((division, index) => (
                <DivisionRow
                  key={division.id}
                  session={session}
                  division={division}
                  isSelected={division.id === selectedId}
                  canMoveUp={index > 0}
                  canMoveDown={index < divisions.length - 1}
                  onSelect={() => onSelect(division.id)}
                  onMove={(offset) => move(index, offset)}
                  fire={fire}
                  mutate={mutate}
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
  session,
  division,
  isSelected,
  canMoveUp,
  canMoveDown,
  onSelect,
  onMove,
  fire,
  mutate,
}: {
  session: AdminSession
  division: AdminDivision
  isSelected: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  onSelect: () => void
  onMove: (offset: -1 | 1) => void
  fire: ReturnType<typeof useAdminAction>['fire']
  mutate: ReturnType<typeof useAdminAction>['mutate']
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <li className="flex min-w-0 items-center gap-1">
      <Button
        variant={isSelected ? 'secondary' : 'ghost'}
        className={cn(
          'h-auto min-w-0 flex-1 justify-between gap-2 py-2',
          isSelected && 'font-semibold',
          !division.inSelectedSession && 'text-muted-foreground',
        )}
        aria-current={isSelected ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className="truncate">{division.name}</span>
        <Badge variant="outline" className="tabular-nums">
          <UsersIcon />
          {division.peopleCount}
        </Badge>
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="flex">
            <Switch
              checked={division.inSelectedSession}
              aria-label={`Include ${division.name} in ${session.name}`}
              onCheckedChange={(checked) =>
                void mutate({
                  key: `include-${division.id}`,
                  action: () =>
                    toggleDivisionInSession({ data: { sessionId: session.id, divisionId: division.id, included: checked } }),
                  optimistic: patchDivisionsIncluded(session.id, [division.id], checked),
                  queueKey: `session-divisions:${session.id}`,
                  success: checked
                    ? `${division.name} is included in ${session.name}.`
                    : `${division.name} is excluded from ${session.name}.`,
                })
              }
            />
          </span>
        </TooltipTrigger>
        <TooltipContent>{division.inSelectedSession ? `Included in ${session.name}` : `Not in ${session.name}`}</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${division.name}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuItem disabled={!canMoveUp} onSelect={() => onMove(-1)}>
              <ArrowUpIcon />
              Move up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!canMoveDown} onSelect={() => onMove(1)}>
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
          fire({
            key: `edit-division-${division.id}`,
            action: () => updateDivision({ data: { id: division.id, ...values } }),
            optimistic: patchUpdateDivision(division.id, values),
            queueKey: `division:${division.id}`,
            coalesce: true,
            success: 'Division updated.',
          })
        }
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${division.name}”?`}
        description={
          <>
            This removes it from the directory and from {pluralize(division.usageCount, 'session')}, and deletes the{' '}
            {pluralize(division.peopleCount, 'person', 'people')} in it with any votes they received. It is blocked while
            voters in any session are registered to it.
          </>
        }
        onConfirm={() =>
          fire({
            key: `delete-division-${division.id}`,
            action: () => deleteDivision({ data: { id: division.id } }),
            optimistic: patchDeleteDivision(division.id),
            queueKey: `division:${division.id}`,
            success: 'Division deleted.',
          })
        }
      />
    </li>
  )
}

function PeoplePanel({
  session,
  division,
  divisions,
  people,
}: {
  session: AdminSession
  division: AdminDivision | null
  divisions: AdminDivision[]
  people: AdminPerson[]
}) {
  const { mutate, fire } = useAdminAction()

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
      onSave={(values) =>
        mutate({
          key: 'create-person',
          action: () => createPerson({ data: values }),
          onResult: (created) => patchInsertPeople([created]),
          success: `Added ${values.name}.`,
        })
      }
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
        mutate({
          key: 'bulk-add',
          action: () => bulkCreatePeople({ data: { divisionId: division.id, names } }),
          onResult: (result) => patchInsertPeople(result.created),
          success: (result) =>
            result.skippedCount > 0
              ? `Added ${pluralize(result.createdCount, 'person', 'people')}, skipped ${result.skippedCount} duplicate${result.skippedCount === 1 ? '' : 's'}.`
              : `Added ${pluralize(result.createdCount, 'person', 'people')}.`,
        })
      }
    />
  )

  return (
    <Card>
      <PanelHeader
        title={
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 break-words">{division.name}</span>
            {division.inSelectedSession ? (
              <Badge variant="secondary">Included in {session.name}</Badge>
            ) : (
              <Badge variant="outline">Not in {session.name}</Badge>
            )}
          </span>
        }
        description={
          <>
            {pluralize(people.length, 'person', 'people')} · used in {pluralize(division.usageCount, 'session')} ·{' '}
            {division.submittedVoterCount} of {division.voterCount} voters submitted in this session
          </>
        }
        actions={
          <>
            {bulkAddButton}
            {addPersonButton}
          </>
        }
      />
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
              <div className="flex flex-wrap justify-center gap-2">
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
                <TableHead className="hidden sm:table-cell">Role</TableHead>
                <TableHead className="w-20 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {people.map((person) => (
                <TableRow key={person.id}>
                  <TableCell className="max-w-0 sm:max-w-none">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PersonAvatar name={person.name} avatarUrl={person.avatarUrl} size="sm" />
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{person.name}</span>
                        {person.roleTitle && (
                          <span className="truncate text-xs text-muted-foreground sm:hidden">{person.roleTitle}</span>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{person.roleTitle ?? '—'}</TableCell>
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
                          fire({
                            key: `edit-person-${person.id}`,
                            action: () => updatePerson({ data: { id: person.id, ...values } }),
                            optimistic: patchUpdatePerson(person.id, values),
                            queueKey: `person:${person.id}`,
                            coalesce: true,
                            success: values.divisionId !== person.divisionId
                              ? `${values.name} moved to ${divisions.find((item) => item.id === values.divisionId)?.name ?? 'another division'}.`
                              : 'Person updated.',
                          })
                        }
                      />
                      <ConfirmDeleteDialog
                        title={`Remove ${person.name}?`}
                        description="This removes them from the directory and every session. Any nominations they received are deleted too. This cannot be undone."
                        confirmLabel="Remove"
                        trigger={
                          <Button variant="ghost" size="icon-sm" aria-label={`Remove ${person.name}`}>
                            <Trash2Icon />
                          </Button>
                        }
                        onConfirm={() =>
                          fire({
                            key: `delete-person-${person.id}`,
                            action: () => deletePerson({ data: { id: person.id } }),
                            optimistic: patchDeletePerson(person.id),
                            queueKey: `person:${person.id}`,
                            success: `${person.name} removed.`,
                          })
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
