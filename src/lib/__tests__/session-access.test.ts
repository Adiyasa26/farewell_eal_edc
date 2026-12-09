import { describe, expect, it } from 'bun:test'
import { gradeCategory, type CategoryInput, type VoteInput } from '../grading'
import {
  clampSlideIndex,
  decideResultsAccess,
  isSessionResultsPublic,
  isUuid,
  moveItem,
  normalizeResultsAccessMode,
  pickSelectedSession,
  resolveResultsSessionId,
  toggleRevealed,
} from '../session-access'

const NOW = new Date('2026-12-09T12:00:00.000Z')
const PAST = '2026-12-09T11:00:00.000Z'
const FUTURE = '2026-12-09T13:00:00.000Z'

describe('normalizeResultsAccessMode / isUuid', () => {
  it('defaults unknown access modes to everyone', () => {
    expect(normalizeResultsAccessMode('big_screen')).toBe('big_screen')
    expect(normalizeResultsAccessMode('everyone')).toBe('everyone')
    expect(normalizeResultsAccessMode('BIG_SCREEN')).toBe('everyone')
    expect(normalizeResultsAccessMode(undefined)).toBe('everyone')
    expect(normalizeResultsAccessMode(null)).toBe('everyone')
  })

  it('accepts only canonical UUIDs', () => {
    expect(isUuid('3f2b6a1e-9c4d-4e1f-8a2b-0c9d8e7f6a5b')).toBe(true)
    expect(isUuid('3F2B6A1E-9C4D-4E1F-8A2B-0C9D8E7F6A5B')).toBe(true)
    expect(isUuid('not-a-uuid')).toBe(false)
    expect(isUuid('')).toBe(false)
    expect(isUuid(42)).toBe(false)
    expect(isUuid(undefined)).toBe(false)
  })
})

describe('isSessionResultsPublic', () => {
  it('opens everyone-mode sessions manually or once the reveal time passes', () => {
    expect(
      isSessionResultsPublic({ resultsAccessMode: 'everyone', resultsOpen: true, resultsRevealAt: null }, NOW),
    ).toBe(true)
    expect(
      isSessionResultsPublic({ resultsAccessMode: 'everyone', resultsOpen: false, resultsRevealAt: PAST }, NOW),
    ).toBe(true)
    expect(
      isSessionResultsPublic({ resultsAccessMode: 'everyone', resultsOpen: false, resultsRevealAt: FUTURE }, NOW),
    ).toBe(false)
    expect(
      isSessionResultsPublic({ resultsAccessMode: 'everyone', resultsOpen: false, resultsRevealAt: null }, NOW),
    ).toBe(false)
  })

  it('never makes big-screen sessions public, even when unlocked', () => {
    expect(
      isSessionResultsPublic({ resultsAccessMode: 'big_screen', resultsOpen: true, resultsRevealAt: PAST }, NOW),
    ).toBe(false)
  })
})

describe('decideResultsAccess', () => {
  it('blocks everyone — including admins and big-screen previews — when there are no results yet', () => {
    for (const accessMode of ['everyone', 'big_screen', 'legacy'] as const) {
      for (const isAdmin of [false, true]) {
        for (const isUnlocked of [false, true]) {
          for (const previewPresentation of [false, true]) {
            expect(
              decideResultsAccess({
                accessMode,
                isAdmin,
                isUnlocked,
                hasResults: false,
                previewPresentation,
              }),
            ).toEqual({ kind: 'no_results' })
          }
        }
      }
    }
  })

  it('big_screen: voters get the notice only, admins get the presenter once votes exist', () => {
    for (const isUnlocked of [true, false]) {
      for (const previewPresentation of [true, false]) {
        expect(
          decideResultsAccess({
            accessMode: 'big_screen',
            isAdmin: false,
            isUnlocked,
            hasResults: true,
            previewPresentation,
          }),
        ).toEqual({ kind: 'big_screen_only' })
        expect(
          decideResultsAccess({
            accessMode: 'big_screen',
            isAdmin: true,
            isUnlocked,
            hasResults: true,
            previewPresentation,
          }),
        ).toEqual({ kind: 'open', presentationMode: 'big_screen' })
      }
    }
  })

  it('everyone + locked: stays locked unless an admin asks to preview the presentation', () => {
    expect(decideResultsAccess({ accessMode: 'everyone', isAdmin: false, isUnlocked: false })).toEqual({
      kind: 'locked',
    })
    expect(
      decideResultsAccess({ accessMode: 'everyone', isAdmin: false, isUnlocked: false, previewPresentation: true }),
    ).toEqual({ kind: 'locked' })
    expect(decideResultsAccess({ accessMode: 'everyone', isAdmin: true, isUnlocked: false })).toEqual({
      kind: 'locked',
    })
    expect(
      decideResultsAccess({ accessMode: 'everyone', isAdmin: true, isUnlocked: false, previewPresentation: true }),
    ).toEqual({ kind: 'open', presentationMode: 'big_screen' })
  })

  it('everyone + unlocked: open for everyone; admins can still present on the big screen', () => {
    expect(decideResultsAccess({ accessMode: 'everyone', isAdmin: false, isUnlocked: true })).toEqual({
      kind: 'open',
      presentationMode: 'everyone',
    })
    expect(
      decideResultsAccess({ accessMode: 'everyone', isAdmin: false, isUnlocked: true, previewPresentation: true }),
    ).toEqual({ kind: 'open', presentationMode: 'everyone' })
    expect(decideResultsAccess({ accessMode: 'everyone', isAdmin: true, isUnlocked: true })).toEqual({
      kind: 'open',
      presentationMode: 'everyone',
    })
    expect(
      decideResultsAccess({ accessMode: 'everyone', isAdmin: true, isUnlocked: true, previewPresentation: true }),
    ).toEqual({ kind: 'open', presentationMode: 'big_screen' })
  })

  it('treats unknown stored modes as everyone', () => {
    expect(decideResultsAccess({ accessMode: 'legacy', isAdmin: false, isUnlocked: true })).toEqual({
      kind: 'open',
      presentationMode: 'everyone',
    })
  })
})

describe('resolveResultsSessionId', () => {
  it('pins non-admins to the active session', () => {
    expect(resolveResultsSessionId({ isAdmin: false, requestedSessionId: 's-other', activeSessionId: 's-live' })).toBe(
      's-live',
    )
    expect(resolveResultsSessionId({ isAdmin: false, requestedSessionId: 's-other', activeSessionId: null })).toBeNull()
  })

  it('lets admins present any session and falls back to the active one', () => {
    expect(resolveResultsSessionId({ isAdmin: true, requestedSessionId: 's-other', activeSessionId: 's-live' })).toBe(
      's-other',
    )
    expect(resolveResultsSessionId({ isAdmin: true, requestedSessionId: null, activeSessionId: 's-live' })).toBe('s-live')
    expect(resolveResultsSessionId({ isAdmin: true, activeSessionId: null })).toBeNull()
  })
})

describe('pickSelectedSession', () => {
  const sessions = [
    { id: 'a', isActive: false },
    { id: 'b', isActive: true },
    { id: 'c', isActive: false },
  ]

  it('prefers the requested session, then the active one, then the first', () => {
    expect(pickSelectedSession(sessions, 'c')?.id).toBe('c')
    expect(pickSelectedSession(sessions, 'missing')?.id).toBe('b')
    expect(pickSelectedSession(sessions)?.id).toBe('b')
    expect(pickSelectedSession(sessions.map((s) => ({ ...s, isActive: false })))?.id).toBe('a')
    expect(pickSelectedSession([], 'a')).toBeNull()
  })
})

describe('presentation helpers', () => {
  it('moves items up and down and ignores out-of-range moves', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b'])
    expect(moveItem(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c'])
    expect(moveItem(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c'])
  })

  it('toggles revealed categories without mutating the previous set', () => {
    const initial = new Set<string>()
    const revealed = toggleRevealed(initial, 'cat-1')
    expect(initial.size).toBe(0)
    expect([...revealed]).toEqual(['cat-1'])
    expect([...toggleRevealed(revealed, 'cat-1')]).toEqual([])
    expect([...toggleRevealed(revealed, 'cat-2')].sort()).toEqual(['cat-1', 'cat-2'])
  })

  it('clamps slide indexes to the deck', () => {
    expect(clampSlideIndex(-1, 5)).toBe(0)
    expect(clampSlideIndex(2, 5)).toBe(2)
    expect(clampSlideIndex(9, 5)).toBe(4)
    expect(clampSlideIndex(3, 0)).toBe(0)
  })
})

describe('per-session grading', () => {
  const category: CategoryInput = { id: 'cat-shared', title: 'Most Helpful Teammate', sortOrder: 1 }
  const ana = { id: 'p-ana', name: 'Ana', divisionId: 'div-a', divisionName: 'A' }
  const ben = { id: 'p-ben', name: 'Ben', divisionId: 'div-b', divisionName: 'B' }

  function vote(person: typeof ana, voterDivisionId: string): VoteInput {
    return {
      categoryId: category.id,
      nomineePersonId: person.id,
      nomineeName: person.name,
      nomineeDivisionId: person.divisionId,
      nomineeDivisionName: person.divisionName,
      voterDivisionId,
    }
  }

  it('grades the same library category independently per session, with per-session tie-breakers', () => {
    // Session 1: a perfect tie (1 cross-division vote each) resolved by the admin.
    const sessionOneVotes = [vote(ana, 'div-b'), vote(ben, 'div-a')]
    const sessionOne = gradeCategory({ ...category, adminTiebreakWinnerPersonId: ben.id }, sessionOneVotes)
    expect(sessionOne.resolution).toBe('admin_tiebreak')
    expect(sessionOne.winner?.personId).toBe(ben.id)

    // Session 2 reuses the category with no tie-breaker and different votes.
    const sessionTwoVotes = [vote(ana, 'div-b'), vote(ana, 'div-a'), vote(ben, 'div-a')]
    const sessionTwo = gradeCategory(category, sessionTwoVotes)
    expect(sessionTwo.resolution).toBe('most_votes')
    expect(sessionTwo.winner?.personId).toBe(ana.id)

    // The same tie without a pick in this session stays pending.
    const sessionThree = gradeCategory(category, sessionOneVotes)
    expect(sessionThree.resolution).toBe('pending_admin_tiebreak')
    expect(sessionThree.winner).toBeNull()
  })
})
