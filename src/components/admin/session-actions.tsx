import { Link, useNavigate } from '@tanstack/react-router'
import { CirclePauseIcon, MonitorPlayIcon, RadioIcon } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { createSession, setActiveSession } from '@/server/functions/admin'
import type { CreateSessionValues } from './session-dialogs'
import { useAdminAction } from './use-admin-action'

export const NO_RESULTS_PRESENT_MESSAGE =
  'No results yet — even admins cannot open or present results until at least one ballot is submitted.'

type ButtonVariant = ComponentProps<typeof Button>['variant']
type ButtonSize = ComponentProps<typeof Button>['size']

/**
 * "Present on Big Screen" link. Stays disabled (with an explanatory tooltip)
 * until the session has at least one submitted nomination.
 */
export function PresentButton({
  session,
  variant = 'outline',
  size = 'sm',
  label = 'Present on Big Screen',
  className,
}: {
  session: { id: string; hasResults: boolean }
  variant?: ButtonVariant
  size?: ButtonSize
  label?: string
  className?: string
}) {
  if (session.hasResults) {
    return (
      <Button asChild variant={variant} size={size} className={className}>
        <Link to="/results" search={{ session: session.id, present: true }}>
          <MonitorPlayIcon data-icon="inline-start" />
          {label}
        </Link>
      </Button>
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex cursor-not-allowed">
          <Button variant={variant} size={size} className={className} disabled>
            <MonitorPlayIcon data-icon="inline-start" />
            {label}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-center">{NO_RESULTS_PRESENT_MESSAGE}</TooltipContent>
    </Tooltip>
  )
}

/** Make live / Deactivate for one session. Server-authoritative with a spinner while pending. */
export function LiveToggleButton({
  session,
  size = 'sm',
  liveLabel = 'Make live',
  className,
}: {
  session: { id: string; name: string; isActive: boolean }
  size?: ButtonSize
  liveLabel?: string
  className?: string
}) {
  const { run, isPending, isBusy } = useAdminAction()
  const key = `live-${session.id}`

  if (session.isActive) {
    return (
      <Button
        variant="outline"
        size={size}
        className={className}
        disabled={isBusy}
        onClick={() =>
          void run(
            key,
            () => setActiveSession({ data: { id: null } }),
            'Session deactivated. Voters see no live session.',
            { affectsBootstrap: true },
          )
        }
      >
        {isPending(key) ? <Spinner data-icon="inline-start" /> : <CirclePauseIcon data-icon="inline-start" />}
        Deactivate
      </Button>
    )
  }

  return (
    <Button
      size={size}
      className={className}
      disabled={isBusy}
      onClick={() =>
        void run(
          key,
          () => setActiveSession({ data: { id: session.id } }),
          `“${session.name}” is now live to voters.`,
          { affectsBootstrap: true },
        )
      }
    >
      {isPending(key) ? <Spinner data-icon="inline-start" /> : <RadioIcon data-icon="inline-start" />}
      {liveLabel}
    </Button>
  )
}

/** Creates (or duplicates) a session, then opens its workspace. */
export function useCreateSession() {
  const navigate = useNavigate()
  const { run } = useAdminAction()

  return async (values: CreateSessionValues): Promise<boolean> => {
    let createdId: string | null = null
    const ok = await run(
      'create-session',
      async () => {
        const created = await createSession({ data: values })
        createdId = created.id
        return created
      },
      `Created “${values.name}”.`,
      { affectsBootstrap: values.activate },
    )
    if (ok && createdId) {
      void navigate({ to: '/admin/sessions/$sessionId', params: { sessionId: createdId } })
    }
    return ok
  }
}
