import { isResultsUnlocked } from './grading'

/** Who may see a session's results once they are unlocked. */
export type ResultsAccessMode = 'everyone' | 'big_screen'

export const RESULTS_ACCESS_MODES: readonly ResultsAccessMode[] = ['everyone', 'big_screen']

export type PresentationMode = 'everyone' | 'big_screen'

export function normalizeResultsAccessMode(value: unknown): ResultsAccessMode {
  return value === 'big_screen' ? 'big_screen' : 'everyone'
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

export interface SessionRevealState {
  resultsOpen: boolean
  resultsRevealAt: Date | string | null
  resultsAccessMode: ResultsAccessMode | string
}

/**
 * True when ordinary voters may see the winners on `/results`.
 * `big_screen` sessions are never public: only admins present them.
 */
export function isSessionResultsPublic(session: SessionRevealState, now: Date = new Date()): boolean {
  if (normalizeResultsAccessMode(session.resultsAccessMode) === 'big_screen') return false
  return isResultsUnlocked(session, now)
}

export type ResultsAccessDecision =
  | { kind: 'no_results' }
  | { kind: 'big_screen_only' }
  | { kind: 'locked' }
  | { kind: 'open'; presentationMode: PresentationMode }

/**
 * Decides what `/results` may return. Only `open` decisions carry winners,
 * candidates or vote counts. Sessions without votes are always blocked — even
 * for admins.
 */
export function decideResultsAccess({
  accessMode,
  isAdmin,
  isUnlocked,
  hasResults = true,
  previewPresentation = false,
}: {
  accessMode: ResultsAccessMode | string
  isAdmin: boolean
  isUnlocked: boolean
  hasResults?: boolean
  previewPresentation?: boolean
}): ResultsAccessDecision {
  if (!hasResults) return { kind: 'no_results' }
  if (normalizeResultsAccessMode(accessMode) === 'big_screen') {
    return isAdmin ? { kind: 'open', presentationMode: 'big_screen' } : { kind: 'big_screen_only' }
  }
  // Admins can rehearse or present a session from /admin before it unlocks.
  if (isAdmin && previewPresentation) return { kind: 'open', presentationMode: 'big_screen' }
  if (!isUnlocked) return { kind: 'locked' }
  return { kind: 'open', presentationMode: 'everyone' }
}

/**
 * Which session a results request may read. Non-admins are pinned to the
 * active session; admins may pick any session and fall back to the active one.
 */
export function resolveResultsSessionId({
  isAdmin,
  requestedSessionId,
  activeSessionId,
}: {
  isAdmin: boolean
  requestedSessionId?: string | null
  activeSessionId: string | null
}): string | null {
  if (isAdmin && requestedSessionId) return requestedSessionId
  return activeSessionId
}

/** The session an admin manages: requested, else active, else the first one listed. */
export function pickSelectedSession<T extends { id: string; isActive: boolean }>(
  sessions: readonly T[],
  requestedId?: string | null,
): T | null {
  if (requestedId) {
    const requested = sessions.find((session) => session.id === requestedId)
    if (requested) return requested
  }
  return sessions.find((session) => session.isActive) ?? sessions[0] ?? null
}

/** Swaps an item with its neighbour; returns the same order when the move is out of range. */
export function moveItem<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const next = [...items]
  const target = index + offset
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

/** Toggles a category's revealed state for the big-screen presentation. */
export function toggleRevealed(revealed: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(revealed)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

export function clampSlideIndex(index: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(Math.max(index, 0), total - 1)
}
