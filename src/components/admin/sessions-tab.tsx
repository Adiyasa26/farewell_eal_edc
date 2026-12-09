import { Link, useNavigate } from '@tanstack/react-router'
import {
  CirclePauseIcon,
  CopyIcon,
  MonitorPlayIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RadioIcon,
  Settings2Icon,
  Trash2Icon,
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
import { Spinner } from '@/components/ui/spinner'
import type { AdminSessionSummary } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { cn } from '@/lib/utils'
import { ConfirmDeleteDialog } from './confirm-delete-dialog'
import { PanelHeader } from './panel-header'
import { CreateSessionDialog, EditSessionDialog, type CreateSessionValues } from './session-dialogs'
import { resultsStatusLabel } from './session-utils'
import { useAdminAction } from './use-admin-action'
import { useCreateSession, useSessionMutations } from './use-session-mutations'

export function SessionsTab({
  sessions,
  selectedSessionId,
}: {
  sessions: AdminSessionSummary[]
  selectedSessionId: string | null
}) {
  const create = useCreateSession()

  return (
    <Card>
      <PanelHeader
        title="Sessions"
        description="Only the live session is visible to voters. Divisions, people and categories are shared by every session."
        actions={
          <CreateSessionDialog
            sessions={sessions}
            trigger={
              <Button size="sm">
                <PlusIcon data-icon="inline-start" />
                Create session
              </Button>
            }
            onCreate={create}
          />
        }
      />
      <CardContent>
        <ul className="flex flex-col gap-3">
          {sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              sessions={sessions}
              isSelected={session.id === selectedSessionId}
              onDuplicate={create}
            />
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function SessionRow({
  session,
  sessions,
  isSelected,
  onDuplicate,
}: {
  session: AdminSessionSummary
  sessions: AdminSessionSummary[]
  isSelected: boolean
  onDuplicate: (values: CreateSessionValues) => Promise<boolean>
}) {
  const navigate = useNavigate()
  const { isPending } = useAdminAction()
  const { setActive, updateSettings, remove } = useSessionMutations()
  const [editOpen, setEditOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  return (
    <li
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between',
        isSelected && 'border-primary/50 bg-accent/30',
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-0 truncate font-semibold">{session.name}</span>
          {session.isActive && (
            <Badge>
              <RadioIcon />
              Live to voters
            </Badge>
          )}
          {isSelected && <Badge variant="outline">Managing</Badge>}
        </div>
        {session.subtitle && <p className="line-clamp-1 text-sm text-muted-foreground">{session.subtitle}</p>}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            {session.enabledCategoriesCount}/{pluralize(session.categoriesCount, 'category', 'categories')}
          </span>
          <span>{pluralize(session.divisionsCount, 'division')}</span>
          <span>
            {session.submissionsCount}/{pluralize(session.votersCount, 'voter')} submitted
          </span>
          <span>{session.votingOpen ? 'Voting open' : 'Voting closed'}</span>
          <span>{resultsStatusLabel(session)}</span>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {!isSelected && (
          <Button variant="outline" size="sm" onClick={() => void navigate({ to: '/admin', search: { session: session.id } })}>
            <Settings2Icon data-icon="inline-start" />
            Manage
          </Button>
        )}
        {session.isActive ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void setActive(null, { key: `toggle-active-${session.id}`, success: 'Session deactivated.' })}
          >
            {isPending(`toggle-active-${session.id}`) ? <Spinner data-icon="inline-start" /> : <CirclePauseIcon data-icon="inline-start" />}
            Deactivate
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              void setActive(session.id, {
                key: `toggle-active-${session.id}`,
                success: `“${session.name}” is now live to voters.`,
              })
            }
          >
            {isPending(`toggle-active-${session.id}`) ? <Spinner data-icon="inline-start" /> : <RadioIcon data-icon="inline-start" />}
            Activate
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${session.name}`}>
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <PencilIcon />
                Edit name &amp; subtitle
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDuplicateOpen(true)}>
                <CopyIcon />
                Duplicate setup
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/results" search={{ session: session.id, present: true }}>
                  <MonitorPlayIcon />
                  Present on big screen
                </Link>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2Icon />
              Delete session
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Dialogs live outside the menu so closing the menu does not unmount them. */}
      <EditSessionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        session={session}
        onSave={(values) => {
          void updateSettings(session, values, { key: `edit-session-${session.id}`, success: 'Session updated.' })
          return Promise.resolve(true)
        }}
      />
      <CreateSessionDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        sessions={sessions}
        copyFromSessionId={session.id}
        onCreate={onDuplicate}
      />
      <ConfirmDeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete “${session.name}”?`}
        description={
          <>
            This deletes the session&apos;s ballot setup, {pluralize(session.votersCount, 'registered voter')} and{' '}
            {pluralize(session.submissionsCount, 'submitted ballot')}.{' '}
            {session.isActive && 'Voters will see no active session until you activate another one. '}
            Library divisions, people and categories are kept. This cannot be undone.
          </>
        }
        onConfirm={() => {
          void remove(session, { isSelected })
          return Promise.resolve(true)
        }}
      />
    </li>
  )
}
