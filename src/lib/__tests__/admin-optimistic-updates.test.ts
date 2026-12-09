import { describe, expect, it } from 'bun:test'
import {
  patchActiveSession,
  patchAddCategoryToSession,
  patchCategoryEnabled,
  patchDeleteDivision,
  patchDivisionsIncluded,
  patchInsertPeople,
  patchRemoveCategoryFromSession,
  patchReorderDivisions,
  patchReorderSessionCategories,
  patchSessionSettings,
  patchTiebreak,
  regradeResult,
} from '../admin-optimistic-updates'
import type { AdminDashboardData, AdminSessionSummary } from '../app-types'
import { gradeAllCategories, type VoteInput } from '../grading'

const SESSION_ID = 's1'

function session(overrides: Partial<AdminSessionSummary> = {}): AdminSessionSummary {
  return {
    id: SESSION_ID,
    name: 'Farewell',
    subtitle: 'Bye',
    isActive: true,
    votingOpen: true,
    resultsOpen: false,
    resultsRevealAt: null,
    resultsAccessMode: 'everyone',
    isResultsUnlocked: false,
    isResultsOpen: false,
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    categoriesCount: 2,
    enabledCategoriesCount: 2,
    divisionsCount: 1,
    votersCount: 0,
    submissionsCount: 0,
    ...overrides,
  }
}

const vote = (categoryId: string, personId: string, nomineeDivisionId: string, voterDivisionId: string): VoteInput => ({
  categoryId,
  nomineePersonId: personId,
  nomineeName: personId.toUpperCase(),
  nomineeDivisionId,
  nomineeDivisionName: nomineeDivisionId,
  voterDivisionId,
})

function makeData(): AdminDashboardData {
  const tieBreakCategory = {
    id: 'c1',
    title: 'Tied',
    sortOrder: 1,
  }
  const { results, summary } = gradeAllCategories(
    [tieBreakCategory, { id: 'c2', title: 'Clear', sortOrder: 2 }],
    [
      vote('c1', 'p1', 'd1', 'd2'),
      vote('c1', 'p2', 'd2', 'd1'),
      vote('c2', 'p1', 'd1', 'd2'),
    ],
  )
  const current = session()
  const timestamp = '2026-01-01T00:00:00.000Z'
  const division = (id: string, name: string, sortOrder: number, inSelectedSession: boolean) => ({
    id,
    name,
    description: null,
    sortOrder,
    peopleCount: 1,
    usageCount: inSelectedSession ? 1 : 0,
    inSelectedSession,
    voterCount: 3,
    submittedVoterCount: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  const sessionCategory = (categoryId: string, title: string, sortOrder: number) => ({
    sessionCategoryId: `sc-${categoryId}`,
    categoryId,
    title,
    description: null,
    emoji: null,
    sortOrder,
    isEnabled: true,
    adminTiebreakWinnerPersonId: null,
    adminTiebreakNote: null,
    adminTiebreakDecidedBy: null,
    adminTiebreakDecidedAt: null,
  })
  const library = (id: string, title: string, inSelectedSession: boolean) => ({
    id,
    title,
    description: null,
    emoji: null,
    sortOrder: 1,
    usageCount: inSelectedSession ? 1 : 0,
    inSelectedSession,
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  return {
    adminOrg: { id: 'org', name: 'Org', slug: 'org' },
    sessions: [current, session({ id: 's2', name: 'Older', isActive: false, createdAt: '2025-01-01T00:00:00.000Z' })],
    activeSessionId: SESSION_ID,
    selectedSession: current,
    sessionCategories: [sessionCategory('c1', 'Tied', 1), sessionCategory('c2', 'Clear', 2)],
    sessionDivisionIds: ['d1'],
    libraryCategories: [library('c1', 'Tied', true), library('c2', 'Clear', true), library('c3', 'Spare', false)],
    divisions: [division('d1', 'Alpha', 1, true), division('d2', 'Beta', 2, false)],
    people: [
      { id: 'p1', divisionId: 'd1', divisionName: 'Alpha', name: 'P1', roleTitle: null, avatarUrl: null, createdAt: timestamp, updatedAt: timestamp },
      { id: 'p2', divisionId: 'd2', divisionName: 'Beta', name: 'P2', roleTitle: null, avatarUrl: null, createdAt: timestamp, updatedAt: timestamp },
    ],
    totalVoters: 3,
    totalSubmissions: 1,
    voterDivisionBreakdown: [{ divisionId: 'd1', divisionName: 'Alpha', registeredVoters: 3, submittedVoters: 1 }],
    results,
    summary,
  } as AdminDashboardData
}

/** A patch must be safe to re-apply over fresh server data that already contains it. */
function expectIdempotent(patch: (data: AdminDashboardData) => AdminDashboardData) {
  const once = patch(makeData())
  expect(patch(once)).toEqual(once)
  return once
}

describe('session patches', () => {
  it('flips settings on both the selected session and the list, recomputing results state', () => {
    const next = expectIdempotent(patchSessionSettings(SESSION_ID, { votingOpen: false, resultsOpen: true }))
    expect(next.selectedSession?.votingOpen).toBe(false)
    expect(next.sessions[0].votingOpen).toBe(false)
    expect(next.selectedSession?.isResultsOpen).toBe(true)

    const bigScreen = patchSessionSettings(SESSION_ID, { resultsAccessMode: 'big_screen' })(next)
    expect(bigScreen.selectedSession?.isResultsUnlocked).toBe(true)
    expect(bigScreen.selectedSession?.isResultsOpen).toBe(false)
  })

  it('moves the live flag and re-sorts active first', () => {
    const next = expectIdempotent(patchActiveSession('s2'))
    expect(next.activeSessionId).toBe('s2')
    expect(next.sessions.map((item) => [item.id, item.isActive])).toEqual([
      ['s2', true],
      [SESSION_ID, false],
    ])
    expect(next.selectedSession?.isActive).toBe(false)
  })
})

describe('category patches', () => {
  it('hides a category from the ballot and drops it from the tally', () => {
    const next = expectIdempotent(patchCategoryEnabled(SESSION_ID, 'c2', false))
    expect(next.selectedSession?.enabledCategoriesCount).toBe(1)
    expect(next.results.map((result) => result.categoryId)).toEqual(['c1'])
    expect(next.summary.totalCategories).toBe(1)
  })

  it('reorders categories and results together', () => {
    const next = expectIdempotent(patchReorderSessionCategories(SESSION_ID, ['c2', 'c1']))
    expect(next.sessionCategories.map((category) => [category.categoryId, category.sortOrder])).toEqual([
      ['c2', 1],
      ['c1', 2],
    ])
    expect(next.results.map((result) => result.categoryId)).toEqual(['c2', 'c1'])
  })

  it('adds and removes library categories without double counting', () => {
    const added = expectIdempotent(patchAddCategoryToSession(SESSION_ID, 'c3'))
    expect(added.sessionCategories.at(-1)?.categoryId).toBe('c3')
    expect(added.libraryCategories.find((category) => category.id === 'c3')).toMatchObject({
      inSelectedSession: true,
      usageCount: 1,
    })
    expect(added.selectedSession?.categoriesCount).toBe(3)

    const removed = patchRemoveCategoryFromSession(SESSION_ID, 'c3')(added)
    expect(patchRemoveCategoryFromSession(SESSION_ID, 'c3')(removed)).toEqual(removed)
    expect(removed.libraryCategories.find((category) => category.id === 'c3')).toMatchObject({
      inSelectedSession: false,
      usageCount: 0,
    })
    expect(removed.selectedSession?.categoriesCount).toBe(2)
  })
})

describe('division and people patches', () => {
  it('includes divisions and syncs ids, counts and the participation breakdown', () => {
    const next = expectIdempotent(patchDivisionsIncluded(SESSION_ID, ['d2'], true))
    expect(next.sessionDivisionIds).toEqual(['d1', 'd2'])
    expect(next.selectedSession?.divisionsCount).toBe(2)
    expect(next.voterDivisionBreakdown.map((row) => row.divisionId)).toEqual(['d1', 'd2'])
    expect(next.divisions[1]).toMatchObject({ inSelectedSession: true, usageCount: 1 })
  })

  it('reorders divisions and the people grouped under them', () => {
    const next = expectIdempotent(patchReorderDivisions(['d2', 'd1']))
    expect(next.divisions.map((division) => division.id)).toEqual(['d2', 'd1'])
    expect(next.people.map((person) => person.id)).toEqual(['p2', 'p1'])
  })

  it('inserts people once and updates division counts', () => {
    const next = expectIdempotent(patchInsertPeople([{ id: 'p3', divisionId: 'd1', name: 'Aaron' }]))
    expect(next.divisions[0].peopleCount).toBe(2)
    expect(next.people.map((person) => person.id)).toEqual(['p3', 'p1', 'p2'])
  })

  it('deletes a division with its people', () => {
    const next = expectIdempotent(patchDeleteDivision('d1'))
    expect(next.divisions.map((division) => division.id)).toEqual(['d2'])
    expect(next.people.map((person) => person.id)).toEqual(['p2'])
    expect(next.sessionDivisionIds).toEqual([])
  })
})

describe('tie-break patches', () => {
  it('regrades a pending category in place and updates the summary', () => {
    const data = makeData()
    expect(data.results[0].resolution).toBe('pending_admin_tiebreak')
    expect(data.summary.pendingTiebreaksCount).toBe(1)

    const decided = expectIdempotent(
      patchTiebreak('c1', {
        adminTiebreakWinnerPersonId: 'p2',
        adminTiebreakNote: 'Committee vote',
        adminTiebreakDecidedBy: 'Admin',
        adminTiebreakDecidedAt: '2026-02-01T00:00:00.000Z',
      }),
    )
    expect(decided.results[0]).toMatchObject({ resolution: 'admin_tiebreak', adminTiebreakNote: 'Committee vote' })
    expect(decided.results[0].winner?.personId).toBe('p2')
    expect(decided.results[0].candidates[0].personId).toBe('p2')
    expect(decided.summary.pendingTiebreaksCount).toBe(0)
    expect(decided.summary.resolvedCategoriesCount).toBe(2)
    expect(decided.sessionCategories[0].adminTiebreakWinnerPersonId).toBe('p2')

    const cleared = patchTiebreak('c1', {
      adminTiebreakWinnerPersonId: null,
      adminTiebreakNote: null,
      adminTiebreakDecidedBy: null,
      adminTiebreakDecidedAt: null,
    })(decided)
    expect(cleared.results[0].resolution).toBe('pending_admin_tiebreak')
    expect(cleared.summary.pendingTiebreaksCount).toBe(1)
  })

  it('reproduces the server grading from tallies alone', () => {
    const data = makeData()
    const regraded = regradeResult(data.results[1], {
      adminTiebreakWinnerPersonId: null,
      adminTiebreakNote: null,
      adminTiebreakDecidedBy: null,
      adminTiebreakDecidedAt: null,
    })
    expect(regraded).toEqual(data.results[1])
  })
})
