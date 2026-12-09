import { Link, useNavigate } from '@tanstack/react-router'
import { CirclePauseIcon, MonitorPlayIcon, PlusIcon, RadioIcon } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import type { AdminSession, AdminSessionSummary } from '@/lib/app-types'
import { createSession, setActiveSession } from '@/server/functions/admin'
import { CreateSessionDialog } from './session-dialogs'
import { useAdminAction } from './use-admin-action'

/** Which session is live to voters vs. which one this admin is managing. */
export function SessionBar({
  sessions,
  selectedSession,
}: {
  sessions: AdminSessionSummary[]
  selectedSession: AdminSession
}) {
  const navigate = useNavigate()
  const { run, isPending, isBusy } = useAdminAction()
  const [createOpen, setCreateOpen] = useState(false)
  const activeSession = sessions.find((session) => session.isActive) ?? null
  const isLive = selectedSession.isActive

  return (
    <Card className="gap-0 py-4">
      <CardContent className="flex flex-col gap-4 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Managing</span>
            <Select
              value={selectedSession.id}
              onValueChange={(id) => void navigate({ to: '/admin', search: { session: id } })}
            >
              <SelectTrigger className="w-full min-w-0 sm:w-72" aria-label="Session to manage">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {sessions.map((session) => (
                    <SelectItem key={session.id} value={session.id}>
                      <span className="truncate">{session.name}</span>
                      {session.isActive && <Badge className="ml-1">Live</Badge>}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Live to voters</span>
            <div className="flex h-9 min-w-0 items-center gap-2 text-sm">
              {activeSession ? (
                <>
                  <RadioIcon className="size-4 shrink-0 text-primary" />
                  <span className="truncate font-medium">{activeSession.name}</span>
                  {isLive && <Badge variant="secondary">This session</Badge>}
                </>
              ) : (
                <>
                  <CirclePauseIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="text-muted-foreground">No active session — voters see a “coming soon” page</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {isLive ? (
            <Button
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() =>
                void run(
                  'deactivate',
                  () => setActiveSession({ data: { id: null } }),
                  'Session deactivated. Voters see no active session.',
                )
              }
            >
              {isPending('deactivate') ? <Spinner data-icon="inline-start" /> : <CirclePauseIcon data-icon="inline-start" />}
              Deactivate
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={isBusy}
              onClick={() =>
                void run(
                  'activate',
                  () => setActiveSession({ data: { id: selectedSession.id } }),
                  `“${selectedSession.name}” is now live to voters.`,
                )
              }
            >
              {isPending('activate') ? <Spinner data-icon="inline-start" /> : <RadioIcon data-icon="inline-start" />}
              Set live
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to="/results" search={{ session: selectedSession.id, present: true }}>
              <MonitorPlayIcon data-icon="inline-start" />
              Present
            </Link>
          </Button>
          <CreateSessionDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            sessions={sessions}
            trigger={
              <Button variant="secondary" size="sm">
                <PlusIcon data-icon="inline-start" />
                New session
              </Button>
            }
            onCreate={async (values) => {
              let createdId: string | null = null
              const ok = await run(
                'create-session',
                async () => {
                  const created = await createSession({ data: values })
                  createdId = created.id
                  return created
                },
                `Created “${values.name}”.`,
              )
              if (ok && createdId) void navigate({ to: '/admin', search: { session: createdId } })
              return ok
            }}
          />
        </div>
      </CardContent>
    </Card>
  )
}
