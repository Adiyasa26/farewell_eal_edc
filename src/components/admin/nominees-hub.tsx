import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  CopyIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RadioIcon,
  Trash2Icon,
  UsersIcon,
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
import type { AdminNomineeGroupsData, AdminNomineeGroupSummary } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { canDeleteNomineeGroup } from '@/lib/nominee-groups'
import { cn } from '@/lib/utils'
import { createNomineeGroup, deleteNomineeGroup, updateNomineeGroup } from '@/server/functions/admin'
import { AdminPageHeader } from './admin-shell'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { NomineeGroupDialog, type NomineeGroupFormValues } from './nominee-group-dialogs'
import { useAdminAction } from './use-admin-action'

/** Creates (or duplicates) a nominee group, then opens it. */
export function useCreateNomineeGroup() {
  const navigate = useNavigate()
  const { run } = useAdminAction()

  return async (values: NomineeGroupFormValues): Promise<boolean> => {
    let createdId: string | null = null
    const ok = await run(
      'create-group',
      async () => {
        const created = await createNomineeGroup({ data: values })
        createdId = created.id
        return created
      },
      (created) =>
        values.copyFromGroupId
          ? `Created “${created.name}” with ${pluralize(created.divisionsCount, 'division')} and ${pluralize(created.peopleCount, 'person', 'people')}.`
          : `Created “${created.name}”.`,
    )
    if (ok && createdId) void navigate({ to: '/admin/nominees/$groupId', params: { groupId: createdId } })
    return ok
  }
}

export function NomineesHub({ data }: { data: AdminNomineeGroupsData }) {
  const create = useCreateNomineeGroup()

  const newGroupButton = (
    <NomineeGroupDialog
      groups={data.groups}
      trigger={
        <Button>
          <PlusIcon data-icon="inline-start" />
          New group
        </Button>
      }
      onSave={create}
    />
  )

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <AdminPageHeader
        title="Nominee Groups"
        description="Reusable groups of divisions and people. Each session uses one group, and divisions or people can be duplicated across groups."
        actions={newGroupButton}
      />

      {data.groups.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>No nominee groups yet</EmptyTitle>
            <EmptyDescription>
              Create a group with the divisions voters belong to and the people they can nominate.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newGroupButton}</EmptyContent>
        </Empty>
      ) : (
        <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.groups.map((group) => (
            <NomineeGroupCard key={group.id} group={group} groups={data.groups} onCreate={create} />
          ))}
        </div>
      )}
    </div>
  )
}

function NomineeGroupCard({
  group,
  groups,
  onCreate,
}: {
  group: AdminNomineeGroupSummary
  groups: AdminNomineeGroupSummary[]
  onCreate: (values: NomineeGroupFormValues) => Promise<boolean>
}) {
  const { run, isPending, isBusy } = useAdminAction()
  const [editOpen, setEditOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const isOpening = useRouterState({
    select: (state) =>
      state.isLoading &&
      state.location.href !== state.resolvedLocation?.href &&
      state.location.pathname === `/admin/nominees/${group.id}`,
  })
  const canDelete = canDeleteNomineeGroup(group.sessionsCount)
  const isCardPending = isPending(`edit-group-${group.id}`) || isPending(`delete-group-${group.id}`)

  return (
    <Card className={cn('min-w-0 gap-4 transition-opacity', isCardPending && 'opacity-60')}>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1.5">
          <CardTitle className="min-w-0 text-lg leading-snug break-words">
            <Link
              to="/admin/nominees/$groupId"
              params={{ groupId: group.id }}
              className="rounded-sm hover:underline focus-visible:underline"
            >
              {group.name}
            </Link>
          </CardTitle>
          {group.description && <CardDescription className="line-clamp-2">{group.description}</CardDescription>}
          <p className="text-sm text-muted-foreground tabular-nums">
            {pluralize(group.divisionsCount, 'division')} · {pluralize(group.peopleCount, 'person', 'people')}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" disabled={isBusy} aria-label={`More actions for ${group.name}`}>
              {isCardPending ? <Spinner /> : <MoreHorizontalIcon />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => setDuplicateOpen(true)}>
                <CopyIcon />
                Duplicate group
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <PencilIcon />
                Edit name &amp; description
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {canDelete ? (
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2Icon />
                Delete group
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem disabled className="flex-col items-start gap-0.5">
                <span className="flex items-center gap-2">
                  <Trash2Icon />
                  Delete group
                </span>
                <span className="pl-6 text-xs">
                  Used by {pluralize(group.sessionsCount, 'session')} — reassign them first.
                </span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>

      <CardContent className="flex min-w-0 flex-col gap-2">
        <Badge variant={group.sessionsCount > 0 ? 'secondary' : 'outline'}>
          Used in {pluralize(group.sessionsCount, 'session')}
        </Badge>
        {group.sessions.length > 0 && (
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {group.sessions.map((session) => (
              <Badge key={session.id} asChild variant={session.isActive ? 'default' : 'outline'} className="max-w-full">
                <Link to="/admin/sessions/$sessionId" params={{ sessionId: session.id }}>
                  {session.isActive && <RadioIcon />}
                  <span className="truncate">{session.name}</span>
                </Link>
              </Badge>
            ))}
          </div>
        )}
      </CardContent>

      <CardFooter className="mt-auto">
        <Button asChild variant="secondary" className={cn('w-full', isOpening && 'opacity-60')}>
          <Link to="/admin/nominees/$groupId" params={{ groupId: group.id }}>
            {isOpening && <Spinner data-icon="inline-start" />}
            Manage group
            {!isOpening && <ArrowRightIcon data-icon="inline-end" />}
          </Link>
        </Button>
      </CardFooter>

      <NomineeGroupDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        group={group}
        groups={groups}
        onSave={(values) =>
          run(
            `edit-group-${group.id}`,
            () => updateNomineeGroup({ data: { id: group.id, name: values.name, description: values.description } }),
            'Nominee group updated.',
          )
        }
      />
      <NomineeGroupDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        copyFromGroupId={group.id}
        groups={groups}
        onSave={onCreate}
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${group.name}”?`}
        description={`This deletes its ${pluralize(group.divisionsCount, 'division')} and ${pluralize(group.peopleCount, 'person', 'people')}. No session uses this group. This cannot be undone.`}
        onConfirm={() =>
          run(`delete-group-${group.id}`, () => deleteNomineeGroup({ data: { id: group.id } }), 'Nominee group deleted.')
        }
      />
    </Card>
  )
}
