import { describe, expect, it } from 'bun:test'
import {
  gradeAllCategories,
  gradeCategory,
  isResultsUnlocked,
  type CategoryInput,
  type VoteInput,
} from '../grading'

const DIV_FE = 'div-fe'
const DIV_BE = 'div-be'
const DIV_PD = 'div-pd'
const DIV_QA = 'div-qa'

function makeVote(
  categoryId: string,
  person: { id: string; name: string; divisionId: string; divisionName: string },
  voterDivisionId: string,
): VoteInput {
  return {
    categoryId,
    nomineePersonId: person.id,
    nomineeName: person.name,
    nomineeDivisionId: person.divisionId,
    nomineeDivisionName: person.divisionName,
    voterDivisionId,
  }
}

const alice = {
  id: 'p-alice',
  name: 'Alice',
  divisionId: DIV_FE,
  divisionName: 'Frontend Developer',
}
const bob = {
  id: 'p-bob',
  name: 'Bob',
  divisionId: DIV_BE,
  divisionName: 'Backend Engineer',
}
const clara = {
  id: 'p-clara',
  name: 'Clara',
  divisionId: DIV_PD,
  divisionName: 'Product & Design',
}
const dani = {
  id: 'p-dani',
  name: 'Dani',
  divisionId: DIV_QA,
  divisionName: 'QA & Release',
}

describe('gradeCategory', () => {
  it('1. returns no_votes when category has zero votes', () => {
    const category: CategoryInput = {
      id: 'cat-1',
      title: 'Si Paling Pagi',
    }

    const result = gradeCategory(category, [])

    expect(result.resolution).toBe('no_votes')
    expect(result.winner).toBeNull()
    expect(result.tiedFinalists).toEqual([])
    expect(result.candidates).toEqual([])
    expect(result.totalVotes).toBe(0)
  })

  it('2. selects clear winner by total votes (most_votes)', () => {
    const category: CategoryInput = {
      id: 'cat-2',
      title: 'Most Helpful Teammate',
    }
    const votes: VoteInput[] = [
      makeVote('cat-2', alice, DIV_FE),
      makeVote('cat-2', alice, DIV_FE),
      makeVote('cat-2', alice, DIV_BE),
      makeVote('cat-2', bob, DIV_FE),
      makeVote('cat-2', bob, DIV_PD),
    ]

    const result = gradeCategory(category, votes)

    expect(result.resolution).toBe('most_votes')
    expect(result.winner?.personId).toBe(alice.id)
    expect(result.winner?.totalVotes).toBe(3)
    expect(result.winner?.crossDivisionVotes).toBe(1)
    expect(result.winner?.sameDivisionVotes).toBe(2)
    expect(result.tiedFinalists).toEqual([])
    expect(result.candidates.map((c) => c.personId)).toEqual([alice.id, bob.id])
  })

  it('3. breaks 2-way total vote tie using cross-division votes', () => {
    const category: CategoryInput = {
      id: 'cat-3',
      title: 'Silent Carry',
    }
    // Alice: 3 votes (2 same-div FE, 1 cross-div BE)
    // Bob: 3 votes (1 same-div BE, 2 cross-div FE/PD) -> Bob wins
    const votes: VoteInput[] = [
      makeVote('cat-3', alice, DIV_FE),
      makeVote('cat-3', alice, DIV_FE),
      makeVote('cat-3', alice, DIV_BE),
      makeVote('cat-3', bob, DIV_BE),
      makeVote('cat-3', bob, DIV_FE),
      makeVote('cat-3', bob, DIV_PD),
    ]

    const result = gradeCategory(category, votes)

    expect(result.resolution).toBe('cross_division_tiebreak')
    expect(result.winner?.personId).toBe(bob.id)
    expect(result.winner?.totalVotes).toBe(3)
    expect(result.winner?.crossDivisionVotes).toBe(2)
    expect(result.tiedFinalists).toEqual([])
    expect(result.candidates.map((c) => c.personId)).toEqual([bob.id, alice.id])
  })

  it('4. resolves 3-way tie on total votes when cross-division votes separate a clear leader or narrow finalists', () => {
    const category: CategoryInput = {
      id: 'cat-4',
      title: 'Best Event Energy',
    }
    // Alice: 2 votes, 0 cross-div
    // Bob: 2 votes, 1 cross-div
    // Clara: 2 votes, 2 cross-div -> Clara wins cleanly via cross_division_tiebreak
    const votesClear: VoteInput[] = [
      makeVote('cat-4', alice, DIV_FE),
      makeVote('cat-4', alice, DIV_FE),
      makeVote('cat-4', bob, DIV_BE),
      makeVote('cat-4', bob, DIV_FE),
      makeVote('cat-4', clara, DIV_FE),
      makeVote('cat-4', clara, DIV_BE),
    ]

    const clearResult = gradeCategory(category, votesClear)
    expect(clearResult.resolution).toBe('cross_division_tiebreak')
    expect(clearResult.winner?.personId).toBe(clara.id)
    expect(clearResult.candidates.map((c) => c.personId)).toEqual([
      clara.id,
      bob.id,
      alice.id,
    ])

    // 3-way tie on total votes (2 each), cross-division narrows to Bob (2) and Clara (2), excluding Alice (0)
    const votesNarrowed: VoteInput[] = [
      makeVote('cat-4', alice, DIV_FE),
      makeVote('cat-4', alice, DIV_FE),
      makeVote('cat-4', bob, DIV_FE),
      makeVote('cat-4', bob, DIV_PD),
      makeVote('cat-4', clara, DIV_FE),
      makeVote('cat-4', clara, DIV_BE),
    ]

    const narrowedResult = gradeCategory(category, votesNarrowed)
    expect(narrowedResult.resolution).toBe('pending_admin_tiebreak')
    expect(narrowedResult.winner).toBeNull()
    expect(narrowedResult.tiedFinalists.map((c) => c.personId)).toEqual([
      bob.id,
      clara.id,
    ])
  })

  it('5. marks pending_admin_tiebreak when tied on both total and cross-division votes with no admin decision', () => {
    const category: CategoryInput = {
      id: 'cat-5',
      title: 'Si Paling Pagi',
    }
    // Alice: 2 total, 1 cross
    // Bob: 2 total, 1 cross
    // Dani: 1 total, 1 cross (not tied)
    const votes: VoteInput[] = [
      makeVote('cat-5', alice, DIV_FE),
      makeVote('cat-5', alice, DIV_BE),
      makeVote('cat-5', bob, DIV_BE),
      makeVote('cat-5', bob, DIV_FE),
      makeVote('cat-5', dani, DIV_FE),
    ]

    const result = gradeCategory(category, votes)

    expect(result.resolution).toBe('pending_admin_tiebreak')
    expect(result.winner).toBeNull()
    expect(result.tiedFinalists.map((c) => c.personId)).toEqual([
      alice.id,
      bob.id,
    ])
    expect(result.candidates[0].isTiedFinalist).toBe(true)
    expect(result.candidates[1].isTiedFinalist).toBe(true)
    expect(result.candidates[2].isTiedFinalist).toBe(false)
  })

  it('6. resolves exact tie when adminTiebreakWinnerPersonId is in T2', () => {
    const category: CategoryInput = {
      id: 'cat-6',
      title: 'Si Paling Pagi',
      adminTiebreakWinnerPersonId: bob.id,
      adminTiebreakNote: 'Consistently online before 7:30 AM',
      adminTiebreakDecidedBy: 'user_admin_1',
      adminTiebreakDecidedAt: '2026-12-07T09:00:00.000Z',
    }
    // Alice & Bob tied at 2 total, 1 cross-division each
    const votes: VoteInput[] = [
      makeVote('cat-6', alice, DIV_FE),
      makeVote('cat-6', alice, DIV_BE),
      makeVote('cat-6', bob, DIV_BE),
      makeVote('cat-6', bob, DIV_FE),
    ]

    const result = gradeCategory(category, votes)

    expect(result.resolution).toBe('admin_tiebreak')
    expect(result.winner?.personId).toBe(bob.id)
    expect(result.winner?.isWinner).toBe(true)
    expect(result.adminTiebreakNote).toBe('Consistently online before 7:30 AM')
    expect(result.adminTiebreakDecidedBy).toBe('user_admin_1')
    // Admin tiebreak winner sorts ahead of other tied finalists even if name comes later alphabetically
    expect(result.candidates.map((c) => c.personId)).toEqual([bob.id, alice.id])
    expect(result.tiedFinalists.map((c) => c.personId)).toEqual([
      bob.id,
      alice.id,
    ])
  })

  it('7. ignores stale adminTiebreakWinnerPersonId not in T2 or when a clear winner exists', () => {
    // Case A: Stale admin pick is Clara, who is NOT in T2 (Alice & Bob are tied)
    const staleOutsideT2: CategoryInput = {
      id: 'cat-7a',
      title: 'Silent Carry',
      adminTiebreakWinnerPersonId: clara.id,
      adminTiebreakNote: 'Old tiebreak before more votes arrived',
    }
    const votesA: VoteInput[] = [
      makeVote('cat-7a', alice, DIV_FE),
      makeVote('cat-7a', alice, DIV_BE),
      makeVote('cat-7a', bob, DIV_BE),
      makeVote('cat-7a', bob, DIV_FE),
      makeVote('cat-7a', clara, DIV_FE),
    ]

    const resultA = gradeCategory(staleOutsideT2, votesA)
    expect(resultA.resolution).toBe('pending_admin_tiebreak')
    expect(resultA.winner).toBeNull()
    expect(resultA.adminTiebreakNote).toBeNull()
    expect(resultA.tiedFinalists.map((c) => c.personId)).toEqual([
      alice.id,
      bob.id,
    ])

    // Case B: Clear winner emerged later; stale admin pick for Bob must be ignored
    const staleWhenClearWinner: CategoryInput = {
      id: 'cat-7b',
      title: 'Most Helpful Teammate',
      adminTiebreakWinnerPersonId: bob.id,
      adminTiebreakNote: 'Old tiebreak',
    }
    const votesB: VoteInput[] = [
      makeVote('cat-7b', alice, DIV_FE),
      makeVote('cat-7b', alice, DIV_BE),
      makeVote('cat-7b', alice, DIV_PD),
      makeVote('cat-7b', bob, DIV_FE),
    ]

    const resultB = gradeCategory(staleWhenClearWinner, votesB)
    expect(resultB.resolution).toBe('most_votes')
    expect(resultB.winner?.personId).toBe(alice.id)
    expect(resultB.adminTiebreakNote).toBeNull()
  })
})

describe('gradeAllCategories', () => {
  it('aggregates results sorted by sortOrder and reports accurate summary metrics', () => {
    const categories: CategoryInput[] = [
      { id: 'c2', title: 'B Category', sortOrder: 2 },
      { id: 'c1', title: 'A Category', sortOrder: 1 },
      { id: 'c3', title: 'C Category', sortOrder: 3 },
    ]
    const votes: VoteInput[] = [
      makeVote('c1', alice, DIV_FE),
      makeVote('c2', alice, DIV_FE),
      makeVote('c2', bob, DIV_BE),
    ]

    const report = gradeAllCategories(categories, votes)
    expect(report.results.map((r) => r.categoryId)).toEqual(['c1', 'c2', 'c3'])
    expect(report.summary).toEqual({
      totalCategories: 3,
      resolvedCategoriesCount: 1,
      pendingTiebreaksCount: 1,
      noVotesCategoriesCount: 1,
      totalVotesCount: 3,
    })
  })
})

describe('isResultsUnlocked', () => {
  const fixedNow = new Date('2026-12-07T12:00:00.000Z')

  it('8. handles all manual open and scheduled reveal boundary cases', () => {
    // Manual open overrides null or future reveal time
    expect(
      isResultsUnlocked({ resultsOpen: true, resultsRevealAt: null }, fixedNow),
    ).toBe(true)
    expect(
      isResultsUnlocked(
        {
          resultsOpen: true,
          resultsRevealAt: new Date('2026-12-08T12:00:00.000Z'),
        },
        fixedNow,
      ),
    ).toBe(true)

    // Closed with null reveal time stays locked
    expect(
      isResultsUnlocked({ resultsOpen: false, resultsRevealAt: null }, fixedNow),
    ).toBe(false)

    // Closed with past reveal time unlocks automatically
    expect(
      isResultsUnlocked(
        {
          resultsOpen: false,
          resultsRevealAt: '2026-12-07T11:59:59.000Z',
        },
        fixedNow,
      ),
    ).toBe(true)

    // Closed with future reveal time stays locked
    expect(
      isResultsUnlocked(
        {
          resultsOpen: false,
          resultsRevealAt: '2026-12-07T12:00:01.000Z',
        },
        fixedNow,
      ),
    ).toBe(false)

    // Exact boundary now === resultsRevealAt unlocks
    expect(
      isResultsUnlocked(
        {
          resultsOpen: false,
          resultsRevealAt: new Date('2026-12-07T12:00:00.000Z'),
        },
        fixedNow,
      ),
    ).toBe(true)
  })
})
