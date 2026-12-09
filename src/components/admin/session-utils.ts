import type { AdminSessionSummary } from '@/lib/app-types'
import type { updateSession } from '@/server/functions/admin'

export type SessionPayload = Parameters<typeof updateSession>[0]['data']

type SessionSettings = Pick<
  AdminSessionSummary,
  'id' | 'name' | 'subtitle' | 'votingOpen' | 'resultsOpen' | 'resultsRevealAt' | 'resultsAccessMode'
>

/** Full `updateSession` payload from the current settings plus the changed fields. */
export function buildSessionPayload(session: SessionSettings, overrides: Partial<SessionPayload> = {}): SessionPayload {
  return {
    id: session.id,
    name: session.name,
    subtitle: session.subtitle,
    votingOpen: session.votingOpen,
    resultsOpen: session.resultsOpen,
    resultsRevealAt: session.resultsRevealAt,
    resultsAccessMode: session.resultsAccessMode,
    ...overrides,
  }
}

export function resultsStatusLabel(
  session: Pick<AdminSessionSummary, 'resultsAccessMode' | 'isResultsOpen' | 'resultsRevealAt' | 'hasResults'>,
): string {
  if (!session.hasResults) return 'No results yet'
  if (session.resultsAccessMode === 'big_screen') return 'Big screen only'
  if (session.isResultsOpen) return 'Results public'
  if (session.resultsRevealAt) return 'Reveal scheduled'
  return 'Results locked'
}
