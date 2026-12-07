export interface CategoryInput {
  id: string
  title: string
  description?: string | null
  emoji?: string | null
  sortOrder?: number
  isActive?: boolean
  adminTiebreakWinnerPersonId?: string | null
  adminTiebreakNote?: string | null
  adminTiebreakDecidedBy?: string | null
  adminTiebreakDecidedAt?: Date | string | null
}

export interface VoteInput {
  categoryId: string
  nomineePersonId: string
  nomineeName: string
  nomineeRoleTitle?: string | null
  nomineeAvatarUrl?: string | null
  nomineeDivisionId: string
  nomineeDivisionName: string
  voterDivisionId: string
}

export interface CandidateTally {
  personId: string
  personName: string
  personRoleTitle: string | null
  personAvatarUrl: string | null
  divisionId: string
  divisionName: string
  totalVotes: number
  crossDivisionVotes: number
  sameDivisionVotes: number
  isWinner: boolean
  isTiedFinalist: boolean
}

export type CategoryResolution =
  | 'no_votes'
  | 'most_votes'
  | 'cross_division_tiebreak'
  | 'admin_tiebreak'
  | 'pending_admin_tiebreak'

export interface CategoryResult {
  categoryId: string
  categoryTitle: string
  categoryDescription: string | null
  categoryEmoji: string | null
  sortOrder: number
  totalVotes: number
  resolution: CategoryResolution
  winner: CandidateTally | null
  tiedFinalists: CandidateTally[]
  candidates: CandidateTally[]
  adminTiebreakNote: string | null
  adminTiebreakDecidedBy: string | null
  adminTiebreakDecidedAt: Date | string | null
}

export interface GradingSummary {
  totalCategories: number
  resolvedCategoriesCount: number
  pendingTiebreaksCount: number
  noVotesCategoriesCount: number
  totalVotesCount: number
}

export interface GradingReport {
  results: CategoryResult[]
  summary: GradingSummary
}

export function isResultsUnlocked(
  settings: {
    resultsOpen: boolean
    resultsRevealAt: Date | string | null
  },
  now: Date = new Date(),
): boolean {
  if (settings.resultsOpen === true) {
    return true
  }

  if (settings.resultsRevealAt == null) {
    return false
  }

  const revealTime =
    settings.resultsRevealAt instanceof Date
      ? settings.resultsRevealAt.getTime()
      : new Date(settings.resultsRevealAt).getTime()

  if (!Number.isFinite(revealTime)) {
    return false
  }

  return revealTime <= now.getTime()
}

export function gradeCategory(
  category: CategoryInput,
  votes: VoteInput[],
): CategoryResult {
  const categoryVotes = votes.filter((vote) => vote.categoryId === category.id)

  if (categoryVotes.length === 0) {
    return {
      categoryId: category.id,
      categoryTitle: category.title,
      categoryDescription: category.description ?? null,
      categoryEmoji: category.emoji ?? null,
      sortOrder: category.sortOrder ?? 0,
      totalVotes: 0,
      resolution: 'no_votes',
      winner: null,
      tiedFinalists: [],
      candidates: [],
      adminTiebreakNote: null,
      adminTiebreakDecidedBy: null,
      adminTiebreakDecidedAt: null,
    }
  }

  const tallyMap = new Map<string, CandidateTally>()

  for (const vote of categoryVotes) {
    const isCrossDivision = vote.voterDivisionId !== vote.nomineeDivisionId
    const existing = tallyMap.get(vote.nomineePersonId)

    if (existing) {
      existing.totalVotes += 1
      if (isCrossDivision) {
        existing.crossDivisionVotes += 1
      } else {
        existing.sameDivisionVotes += 1
      }
    } else {
      tallyMap.set(vote.nomineePersonId, {
        personId: vote.nomineePersonId,
        personName: vote.nomineeName,
        personRoleTitle: vote.nomineeRoleTitle ?? null,
        personAvatarUrl: vote.nomineeAvatarUrl ?? null,
        divisionId: vote.nomineeDivisionId,
        divisionName: vote.nomineeDivisionName,
        totalVotes: 1,
        crossDivisionVotes: isCrossDivision ? 1 : 0,
        sameDivisionVotes: isCrossDivision ? 0 : 1,
        isWinner: false,
        isTiedFinalist: false,
      })
    }
  }

  const candidates = Array.from(tallyMap.values())

  // Tier 1: Highest totalVotes
  let maxTotalVotes = -1
  for (const candidate of candidates) {
    if (candidate.totalVotes > maxTotalVotes) {
      maxTotalVotes = candidate.totalVotes
    }
  }
  const tier1 = candidates.filter((c) => c.totalVotes === maxTotalVotes)

  let resolution: CategoryResolution
  let winnerPersonId: string | null = null
  let tiedFinalistIds = new Set<string>()
  let usedAdminTiebreak = false

  if (tier1.length === 1) {
    resolution = 'most_votes'
    winnerPersonId = tier1[0].personId
  } else {
    // Tier 2: Highest crossDivisionVotes among Tier 1 leaders
    let maxCrossDivisionVotes = -1
    for (const candidate of tier1) {
      if (candidate.crossDivisionVotes > maxCrossDivisionVotes) {
        maxCrossDivisionVotes = candidate.crossDivisionVotes
      }
    }
    const tier2 = tier1.filter(
      (c) => c.crossDivisionVotes === maxCrossDivisionVotes,
    )

    if (tier2.length === 1) {
      resolution = 'cross_division_tiebreak'
      winnerPersonId = tier2[0].personId
    } else {
      // Tier 3: Still tied on both totalVotes and crossDivisionVotes
      tiedFinalistIds = new Set(tier2.map((c) => c.personId))

      const adminPick = category.adminTiebreakWinnerPersonId ?? null
      if (adminPick && tiedFinalistIds.has(adminPick)) {
        resolution = 'admin_tiebreak'
        winnerPersonId = adminPick
        usedAdminTiebreak = true
      } else {
        resolution = 'pending_admin_tiebreak'
        winnerPersonId = null
      }
    }
  }

  for (const candidate of candidates) {
    candidate.isWinner = winnerPersonId !== null && candidate.personId === winnerPersonId
    candidate.isTiedFinalist = tiedFinalistIds.has(candidate.personId)
  }

  candidates.sort((a, b) => {
    if (b.totalVotes !== a.totalVotes) {
      return b.totalVotes - a.totalVotes
    }
    if (b.crossDivisionVotes !== a.crossDivisionVotes) {
      return b.crossDivisionVotes - a.crossDivisionVotes
    }
    const aWonAdmin = usedAdminTiebreak && a.isWinner ? 1 : 0
    const bWonAdmin = usedAdminTiebreak && b.isWinner ? 1 : 0
    if (bWonAdmin !== aWonAdmin) {
      return bWonAdmin - aWonAdmin
    }
    return a.personName.localeCompare(b.personName)
  })

  const winner = winnerPersonId
    ? candidates.find((c) => c.personId === winnerPersonId) ?? null
    : null

  const tiedFinalists = candidates.filter((c) => c.isTiedFinalist)

  return {
    categoryId: category.id,
    categoryTitle: category.title,
    categoryDescription: category.description ?? null,
    categoryEmoji: category.emoji ?? null,
    sortOrder: category.sortOrder ?? 0,
    totalVotes: categoryVotes.length,
    resolution,
    winner,
    tiedFinalists,
    candidates,
    adminTiebreakNote: usedAdminTiebreak ? (category.adminTiebreakNote ?? null) : null,
    adminTiebreakDecidedBy: usedAdminTiebreak
      ? (category.adminTiebreakDecidedBy ?? null)
      : null,
    adminTiebreakDecidedAt: usedAdminTiebreak
      ? (category.adminTiebreakDecidedAt ?? null)
      : null,
  }
}

export function gradeAllCategories(
  categories: CategoryInput[],
  votes: VoteInput[],
): GradingReport {
  const votesByCategory = new Map<string, VoteInput[]>()
  for (const vote of votes) {
    const list = votesByCategory.get(vote.categoryId)
    if (list) {
      list.push(vote)
    } else {
      votesByCategory.set(vote.categoryId, [vote])
    }
  }

  const sortedCategories = [...categories].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    if (orderDiff !== 0) return orderDiff
    return a.title.localeCompare(b.title)
  })

  const results = sortedCategories.map((category) =>
    gradeCategory(category, votesByCategory.get(category.id) ?? []),
  )

  let resolvedCategoriesCount = 0
  let pendingTiebreaksCount = 0
  let noVotesCategoriesCount = 0
  let totalVotesCount = 0

  for (const result of results) {
    totalVotesCount += result.totalVotes
    if (result.resolution === 'pending_admin_tiebreak') {
      pendingTiebreaksCount += 1
    } else if (result.resolution === 'no_votes') {
      noVotesCategoriesCount += 1
    } else {
      resolvedCategoriesCount += 1
    }
  }

  return {
    results,
    summary: {
      totalCategories: results.length,
      resolvedCategoriesCount,
      pendingTiebreaksCount,
      noVotesCategoriesCount,
      totalVotesCount,
    },
  }
}
