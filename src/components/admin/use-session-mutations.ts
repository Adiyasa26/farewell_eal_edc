import { useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import {
  buildCreatedSessionSummary,
  patchActiveSession,
  patchBootstrapSession,
  patchInsertSession,
  patchRemoveSession,
  patchSessionSettings,
  type SessionSettingsChange,
} from '@/lib/admin-optimistic-updates'
import type { AdminSessionSummary, AppBootstrap } from '@/lib/app-types'
import { createSession, deleteSession, setActiveSession, updateSession } from '@/server/functions/admin'
import type { CreateSessionValues } from './session-dialogs'
import { buildSessionPayload } from './session-utils'
import { useAdminAction } from './use-admin-action'

type SessionLike = Pick<
  AdminSessionSummary,
  'id' | 'name' | 'subtitle' | 'isActive' | 'votingOpen' | 'resultsOpen' | 'resultsRevealAt' | 'resultsAccessMode'
>

function clearActiveSession(bootstrap: AppBootstrap): AppBootstrap {
  return { ...bootstrap, activeSession: null, voterProfile: null, hasCategories: false, submittedNominations: [] }
}

/**
 * Session-level admin mutations. Every `updateSession` call for a session runs
 * on one serialized channel (newest payload wins), because each request sends
 * the full settings object and must never be overtaken by an older one.
 */
export function useSessionMutations() {
  const navigate = useNavigate()
  const { mutate } = useAdminAction()

  const updateSettings = useCallback(
    (session: SessionLike, change: SessionSettingsChange, options: { key: string; success?: string }) =>
      mutate({
        key: options.key,
        action: () => updateSession({ data: buildSessionPayload(session, change) }),
        optimistic: patchSessionSettings(session.id, change),
        queueKey: `session-settings:${session.id}`,
        coalesce: true,
        affectsBootstrap: session.isActive,
        bootstrapPatch: session.isActive ? patchBootstrapSession(session.id, change) : undefined,
        success: options.success,
      }),
    [mutate],
  )

  const setActive = useCallback(
    (id: string | null, options: { key: string; success?: string }) =>
      mutate({
        key: options.key,
        action: () => setActiveSession({ data: { id } }),
        optimistic: patchActiveSession(id),
        queueKey: 'active-session',
        coalesce: true,
        affectsBootstrap: true,
        // Switching to another session needs its full bootstrap; going dark does not.
        bootstrapPatch: id === null ? clearActiveSession : undefined,
        success: options.success,
      }),
    [mutate],
  )

  const remove = useCallback(
    (session: SessionLike, options: { isSelected: boolean }) =>
      mutate({
        key: `delete-session-${session.id}`,
        action: () => deleteSession({ data: { id: session.id } }),
        optimistic: patchRemoveSession(session.id),
        affectsBootstrap: session.isActive,
        bootstrapPatch: session.isActive ? clearActiveSession : undefined,
        success: 'Session deleted.',
        // Leave the deleted session once the server confirms; the refresh then loads the fallback session.
        onSuccess: options.isSelected ? () => navigate({ to: '/admin', search: {} }) : undefined,
      }),
    [mutate, navigate],
  )

  return { updateSettings, setActive, remove }
}

const DEFAULT_SESSION_SUBTITLE = 'Celebrate the people who made this journey unforgettable.'

/**
 * Creates (or duplicates) a session: awaits only the create call, inserts the
 * new row with its server id at once, then opens it. The dialog never waits
 * for a dashboard refresh; the new session's own loader brings its full data.
 */
export function useCreateSession() {
  const navigate = useNavigate()
  const { mutate } = useAdminAction()

  return useCallback(
    (values: CreateSessionValues) =>
      mutate({
        key: 'create-session',
        action: () => createSession({ data: values }),
        onResult: (created) =>
          patchInsertSession(
            buildCreatedSessionSummary(
              created,
              values.subtitle.trim() || DEFAULT_SESSION_SUBTITLE,
              // Approximation until the new session loads (copied setups may hide some categories).
              created.categoriesCount,
            ),
          ),
        success: `Created “${values.name}”.`,
        affectsBootstrap: values.activate,
        skipRefresh: true,
        onSuccess: (created) => navigate({ to: '/admin', search: { session: created.id } }),
      }),
    [mutate, navigate],
  )
}
