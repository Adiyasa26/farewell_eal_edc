import type {
  AdminDashboardData,
  AdminDivision,
  AdminLibraryCategory,
  AdminPerson,
  AdminSessionCategory,
  AdminSessionSummary,
  AppBootstrap,
} from './app-types'
import { gradeCategory, isResultsUnlocked, type CategoryResult, type GradingSummary, type VoteInput } from './grading'
import { isSessionResultsPublic, normalizeResultsAccessMode, type ResultsAccessMode } from './session-access'

/**
 * Idempotent "set" transforms over the admin dashboard payload, used as
 * optimistic patches. Each one can be re-applied on top of fresh server data
 * that already contains the change without double-counting anything.
 */

type Data = AdminDashboardData

export interface SessionSettingsChange {
  name?: string
  subtitle?: string
  votingOpen?: boolean
  resultsOpen?: boolean
  resultsRevealAt?: string | null
  resultsAccessMode?: ResultsAccessMode
}

function withDerivedResultsState<S extends AdminSessionSummary>(session: S, change: SessionSettingsChange, now: Date): S {
  const next = { ...session, ...change }
  next.resultsAccessMode = normalizeResultsAccessMode(next.resultsAccessMode)
  next.isResultsUnlocked = isResultsUnlocked(next, now)
  next.isResultsOpen = isSessionResultsPublic(next, now)
  return next
}

/** Mirrors every count that lives on both the selected session and its row in `sessions`. */
function updateSessionEverywhere(
  data: Data,
  sessionId: string,
  update: <S extends AdminSessionSummary>(session: S) => S,
): Data {
  let changed = false
  const sessions = data.sessions.map((session) => {
    if (session.id !== sessionId) return session
    changed = true
    return update(session)
  })
  const selectedSession =
    data.selectedSession && data.selectedSession.id === sessionId ? update(data.selectedSession) : data.selectedSession
  if (!changed && selectedSession === data.selectedSession) return data
  return { ...data, sessions, selectedSession }
}

export function patchSessionSettings(sessionId: string, change: SessionSettingsChange, now = new Date()) {
  return (data: Data): Data => updateSessionEverywhere(data, sessionId, (session) => withDerivedResultsState(session, change, now))
}

/** Bootstrap counterpart of `patchSessionSettings` for the live session. */
export function patchBootstrapSession(sessionId: string, change: SessionSettingsChange, now = new Date()) {
  return (bootstrap: AppBootstrap): AppBootstrap => {
    const active = bootstrap.activeSession
    if (!active || active.id !== sessionId) return bootstrap
    const next = { ...active, ...change }
    next.resultsAccessMode = normalizeResultsAccessMode(next.resultsAccessMode)
    next.isResultsOpen = isSessionResultsPublic(next, now)
    return { ...bootstrap, activeSession: next }
  }
}

function sortSessions<S extends AdminSessionSummary>(sessions: S[]): S[] {
  return [...sessions].sort(
    (a, b) => Number(b.isActive) - Number(a.isActive) || b.createdAt.localeCompare(a.createdAt),
  )
}

export function patchActiveSession(activeId: string | null) {
  return (data: Data): Data => {
    if (data.activeSessionId === activeId && data.sessions.every((session) => session.isActive === (session.id === activeId))) {
      return data
    }
    const sessions = sortSessions(data.sessions.map((session) => ({ ...session, isActive: session.id === activeId })))
    const selectedSession = data.selectedSession
      ? { ...data.selectedSession, isActive: data.selectedSession.id === activeId }
      : null
    return { ...data, sessions, selectedSession, activeSessionId: activeId }
  }
}

export function patchRemoveSession(sessionId: string) {
  return (data: Data): Data => {
    if (!data.sessions.some((session) => session.id === sessionId)) return data
    return {
      ...data,
      sessions: data.sessions.filter((session) => session.id !== sessionId),
      activeSessionId: data.activeSessionId === sessionId ? null : data.activeSessionId,
    }
  }
}

export function patchInsertSession(session: AdminSessionSummary) {
  return (data: Data): Data => {
    if (data.sessions.some((item) => item.id === session.id)) return data
    const base = session.isActive ? patchActiveSession(session.id)(data) : data
    return { ...base, sessions: sortSessions([session, ...base.sessions]) }
  }
}

/** Placeholder summary row for a just-created session (server defaults). */
export function buildCreatedSessionSummary(
  created: { id: string; name: string; isActive: boolean; divisionsCount: number; categoriesCount: number },
  subtitle: string,
  enabledCategoriesCount: number,
  now = new Date(),
): AdminSessionSummary {
  const timestamp = now.toISOString()
  return {
    id: created.id,
    name: created.name,
    subtitle,
    isActive: created.isActive,
    votingOpen: true,
    resultsOpen: false,
    resultsRevealAt: null,
    resultsAccessMode: 'everyone',
    isResultsUnlocked: false,
    isResultsOpen: false,
    createdAt: timestamp,
    updatedAt: timestamp,
    categoriesCount: created.categoriesCount,
    enabledCategoriesCount,
    divisionsCount: created.divisionsCount,
    votersCount: 0,
    submissionsCount: 0,
  }
}

// ---------------------------------------------------------------------------
// Results helpers
// ---------------------------------------------------------------------------

export function summarizeResults(results: readonly CategoryResult[]): GradingSummary {
  const summary: GradingSummary = {
    totalCategories: results.length,
    resolvedCategoriesCount: 0,
    pendingTiebreaksCount: 0,
    noVotesCategoriesCount: 0,
    totalVotesCount: 0,
  }
  for (const result of results) {
    summary.totalVotesCount += result.totalVotes
    if (result.resolution === 'pending_admin_tiebreak') summary.pendingTiebreaksCount += 1
    else if (result.resolution === 'no_votes') summary.noVotesCategoriesCount += 1
    else summary.resolvedCategoriesCount += 1
  }
  return summary
}

function withResults(data: Data, results: CategoryResult[]): Data {
  return { ...data, results, summary: summarizeResults(results) }
}

/**
 * Re-grades one category from its existing tallies with a new admin pick.
 * Votes are rebuilt from each candidate's same/cross-division counts, which
 * is all `gradeCategory` needs to reproduce the standings.
 */
export function regradeResult(
  result: CategoryResult,
  tiebreak: {
    adminTiebreakWinnerPersonId: string | null
    adminTiebreakNote: string | null
    adminTiebreakDecidedBy: string | null
    adminTiebreakDecidedAt: string | null
  },
): CategoryResult {
  const votes: VoteInput[] = []
  for (const candidate of result.candidates) {
    const vote = {
      categoryId: result.categoryId,
      nomineePersonId: candidate.personId,
      nomineeName: candidate.personName,
      nomineeRoleTitle: candidate.personRoleTitle,
      nomineeAvatarUrl: candidate.personAvatarUrl,
      nomineeDivisionId: candidate.divisionId,
      nomineeDivisionName: candidate.divisionName,
    }
    for (let index = 0; index < candidate.sameDivisionVotes; index += 1) {
      votes.push({ ...vote, voterDivisionId: candidate.divisionId })
    }
    for (let index = 0; index < candidate.crossDivisionVotes; index += 1) {
      votes.push({ ...vote, voterDivisionId: `__cross__${candidate.divisionId}` })
    }
  }
  return gradeCategory(
    {
      id: result.categoryId,
      title: result.categoryTitle,
      description: result.categoryDescription,
      emoji: result.categoryEmoji,
      sortOrder: result.sortOrder,
      ...tiebreak,
    },
    votes,
  )
}

export function patchTiebreak(
  categoryId: string,
  tiebreak: {
    adminTiebreakWinnerPersonId: string | null
    adminTiebreakNote: string | null
    adminTiebreakDecidedBy: string | null
    adminTiebreakDecidedAt: string | null
  },
) {
  return (data: Data): Data => {
    const sessionCategories = data.sessionCategories.map((category) =>
      category.categoryId === categoryId ? { ...category, ...tiebreak } : category,
    )
    const results = data.results.map((result) => (result.categoryId === categoryId ? regradeResult(result, tiebreak) : result))
    return { ...withResults(data, results), sessionCategories }
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

function recountCategories(data: Data, sessionId: string, sessionCategories: AdminSessionCategory[]): Data {
  const categoriesCount = sessionCategories.length
  const enabledCategoriesCount = sessionCategories.filter((category) => category.isEnabled).length
  const next = updateSessionEverywhere(data, sessionId, (session) =>
    session.categoriesCount === categoriesCount && session.enabledCategoriesCount === enabledCategoriesCount
      ? session
      : { ...session, categoriesCount, enabledCategoriesCount },
  )
  return { ...next, sessionCategories }
}

function isSelected(data: Data, sessionId: string): boolean {
  return data.selectedSession?.id === sessionId
}

export function patchCategoryEnabled(sessionId: string, categoryId: string, isEnabled: boolean) {
  return (data: Data): Data => {
    if (!isSelected(data, sessionId)) return data
    const target = data.sessionCategories.find((category) => category.categoryId === categoryId)
    if (!target || target.isEnabled === isEnabled) return data
    const sessionCategories = data.sessionCategories.map((category) =>
      category.categoryId === categoryId ? { ...category, isEnabled } : category,
    )
    let next = recountCategories(data, sessionId, sessionCategories)
    // Hidden categories drop out of the tally; re-enabled ones return with the next refresh.
    if (!isEnabled) next = withResults(next, next.results.filter((result) => result.categoryId !== categoryId))
    return next
  }
}

function orderBy<T>(items: readonly T[], orderedIds: readonly string[], getId: (item: T) => string): T[] {
  const position = new Map(orderedIds.map((id, index) => [id, index]))
  return [...items].sort(
    (a, b) => (position.get(getId(a)) ?? Number.MAX_SAFE_INTEGER) - (position.get(getId(b)) ?? Number.MAX_SAFE_INTEGER),
  )
}

export function patchReorderSessionCategories(sessionId: string, orderedCategoryIds: readonly string[]) {
  return (data: Data): Data => {
    if (!isSelected(data, sessionId)) return data
    const sessionCategories = orderBy(data.sessionCategories, orderedCategoryIds, (category) => category.categoryId).map(
      (category, index) => (category.sortOrder === index + 1 ? category : { ...category, sortOrder: index + 1 }),
    )
    const sortOrderById = new Map(sessionCategories.map((category) => [category.categoryId, category.sortOrder]))
    const results = orderBy(data.results, orderedCategoryIds, (result) => result.categoryId).map((result) => ({
      ...result,
      sortOrder: sortOrderById.get(result.categoryId) ?? result.sortOrder,
    }))
    return { ...data, sessionCategories, results }
  }
}

function setLibraryMembership(category: AdminLibraryCategory, inSession: boolean): AdminLibraryCategory {
  if (category.inSelectedSession === inSession) return category
  return {
    ...category,
    inSelectedSession: inSession,
    usageCount: Math.max(0, category.usageCount + (inSession ? 1 : -1)),
  }
}

export function patchAddCategoryToSession(sessionId: string, categoryId: string) {
  return (data: Data): Data => {
    if (!isSelected(data, sessionId)) return data
    if (data.sessionCategories.some((category) => category.categoryId === categoryId)) return data
    const library = data.libraryCategories.find((category) => category.id === categoryId)
    if (!library) return data
    const sortOrder = data.sessionCategories.reduce((max, category) => Math.max(max, category.sortOrder), 0) + 1
    const entry: AdminSessionCategory = {
      sessionCategoryId: `optimistic:${categoryId}`,
      categoryId,
      title: library.title,
      description: library.description,
      emoji: library.emoji,
      sortOrder,
      isEnabled: true,
      adminTiebreakWinnerPersonId: null,
      adminTiebreakNote: null,
      adminTiebreakDecidedBy: null,
      adminTiebreakDecidedAt: null,
    }
    const next = recountCategories(data, sessionId, [...data.sessionCategories, entry])
    return {
      ...next,
      libraryCategories: data.libraryCategories.map((category) =>
        category.id === categoryId ? setLibraryMembership(category, true) : category,
      ),
    }
  }
}

export function patchRemoveCategoryFromSession(sessionId: string, categoryId: string) {
  return (data: Data): Data => {
    if (!isSelected(data, sessionId)) return data
    if (!data.sessionCategories.some((category) => category.categoryId === categoryId)) return data
    const next = recountCategories(
      data,
      sessionId,
      data.sessionCategories.filter((category) => category.categoryId !== categoryId),
    )
    return {
      ...withResults(next, next.results.filter((result) => result.categoryId !== categoryId)),
      libraryCategories: data.libraryCategories.map((category) =>
        category.id === categoryId ? setLibraryMembership(category, false) : category,
      ),
    }
  }
}

export function patchInsertCategory(
  created: { id: string; title: string; description: string | null; emoji: string | null; sortOrder: number },
  attachToSessionId: string | null,
  now = new Date(),
) {
  return (data: Data): Data => {
    if (data.libraryCategories.some((category) => category.id === created.id)) return data
    const timestamp = now.toISOString()
    const withLibrary: Data = {
      ...data,
      libraryCategories: [
        ...data.libraryCategories,
        {
          ...created,
          usageCount: 0,
          inSelectedSession: false,
          createdAt: timestamp,
          updatedAt: timestamp,
        },
      ],
    }
    if (!attachToSessionId) return withLibrary
    if (!isSelected(withLibrary, attachToSessionId)) {
      // Attached to a session we are not looking at: only its counts change.
      return {
        ...updateSessionEverywhere(withLibrary, attachToSessionId, (session) => ({
          ...session,
          categoriesCount: session.categoriesCount + 1,
          enabledCategoriesCount: session.enabledCategoriesCount + 1,
        })),
        libraryCategories: withLibrary.libraryCategories.map((category) =>
          category.id === created.id ? { ...category, usageCount: 1 } : category,
        ),
      }
    }
    return patchAddCategoryToSession(attachToSessionId, created.id)(withLibrary)
  }
}

export function patchUpdateCategory(
  categoryId: string,
  fields: { title: string; description: string | null; emoji: string | null },
) {
  return (data: Data): Data => ({
    ...data,
    libraryCategories: data.libraryCategories.map((category) =>
      category.id === categoryId ? { ...category, ...fields } : category,
    ),
    sessionCategories: data.sessionCategories.map((category) =>
      category.categoryId === categoryId ? { ...category, ...fields } : category,
    ),
    results: data.results.map((result) =>
      result.categoryId === categoryId
        ? { ...result, categoryTitle: fields.title, categoryDescription: fields.description, categoryEmoji: fields.emoji }
        : result,
    ),
  })
}

export function patchDeleteCategory(categoryId: string) {
  return (data: Data): Data => {
    if (!data.libraryCategories.some((category) => category.id === categoryId)) return data
    const selectedId = data.selectedSession?.id
    const base =
      selectedId && data.sessionCategories.some((category) => category.categoryId === categoryId)
        ? patchRemoveCategoryFromSession(selectedId, categoryId)(data)
        : data
    return { ...base, libraryCategories: base.libraryCategories.filter((category) => category.id !== categoryId) }
  }
}

// ---------------------------------------------------------------------------
// Divisions
// ---------------------------------------------------------------------------

function sortPeople(people: AdminPerson[], divisions: readonly AdminDivision[]): AdminPerson[] {
  const order = new Map(divisions.map((division, index) => [division.id, index]))
  return [...people].sort(
    (a, b) =>
      (order.get(a.divisionId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.divisionId) ?? Number.MAX_SAFE_INTEGER) ||
      a.divisionName.localeCompare(b.divisionName) ||
      a.name.localeCompare(b.name),
  )
}

/** Rebuilds the selected session's division-derived fields from `divisions`. */
function syncSessionDivisions(data: Data, divisions: AdminDivision[]): Data {
  const sessionDivisionIds = divisions.filter((division) => division.inSelectedSession).map((division) => division.id)
  const breakdownById = new Map(data.voterDivisionBreakdown.map((row) => [row.divisionId, row]))
  const voterDivisionBreakdown = divisions
    .filter((division) => division.inSelectedSession)
    .map((division) => {
      const existing = breakdownById.get(division.id)
      return {
        divisionId: division.id,
        divisionName: division.name,
        registeredVoters: existing?.registeredVoters ?? division.voterCount,
        submittedVoters: existing?.submittedVoters ?? division.submittedVoterCount,
      }
    })
  const selectedId = data.selectedSession?.id
  const base = selectedId
    ? updateSessionEverywhere(data, selectedId, (session) =>
        session.divisionsCount === sessionDivisionIds.length ? session : { ...session, divisionsCount: sessionDivisionIds.length },
      )
    : data
  return { ...base, divisions, sessionDivisionIds, voterDivisionBreakdown }
}

function setDivisionMembership(division: AdminDivision, included: boolean): AdminDivision {
  if (division.inSelectedSession === included) return division
  return {
    ...division,
    inSelectedSession: included,
    usageCount: Math.max(0, division.usageCount + (included ? 1 : -1)),
  }
}

export function patchDivisionsIncluded(sessionId: string, divisionIds: readonly string[], included: boolean) {
  return (data: Data): Data => {
    if (!isSelected(data, sessionId)) return data
    const targets = new Set(divisionIds)
    if (data.divisions.every((division) => !targets.has(division.id) || division.inSelectedSession === included)) return data
    return syncSessionDivisions(
      data,
      data.divisions.map((division) => (targets.has(division.id) ? setDivisionMembership(division, included) : division)),
    )
  }
}

export function patchReorderDivisions(orderedIds: readonly string[]) {
  return (data: Data): Data => {
    const divisions = orderBy(data.divisions, orderedIds, (division) => division.id).map((division, index) =>
      division.sortOrder === index + 1 ? division : { ...division, sortOrder: index + 1 },
    )
    return { ...syncSessionDivisions(data, divisions), people: sortPeople(data.people, divisions) }
  }
}

export function patchInsertDivision(
  created: { id: string; name: string; description: string | null; sortOrder: number },
  attachToSessionId: string | null,
  now = new Date(),
) {
  return (data: Data): Data => {
    if (data.divisions.some((division) => division.id === created.id)) return data
    const timestamp = now.toISOString()
    const attachHere = attachToSessionId !== null && isSelected(data, attachToSessionId)
    const division: AdminDivision = {
      ...created,
      peopleCount: 0,
      usageCount: attachToSessionId ? 1 : 0,
      inSelectedSession: attachHere,
      voterCount: 0,
      submittedVoterCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    const divisions = [...data.divisions, division].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
    )
    return syncSessionDivisions(data, divisions)
  }
}

export function patchUpdateDivision(divisionId: string, fields: { name: string; description: string | null }) {
  return (data: Data): Data => ({
    ...data,
    divisions: data.divisions.map((division) => (division.id === divisionId ? { ...division, ...fields } : division)),
    people: data.people.map((person) => (person.divisionId === divisionId ? { ...person, divisionName: fields.name } : person)),
    voterDivisionBreakdown: data.voterDivisionBreakdown.map((row) =>
      row.divisionId === divisionId ? { ...row, divisionName: fields.name } : row,
    ),
  })
}

export function patchDeleteDivision(divisionId: string) {
  return (data: Data): Data => {
    if (!data.divisions.some((division) => division.id === divisionId)) return data
    return {
      ...syncSessionDivisions(
        data,
        data.divisions.filter((division) => division.id !== divisionId),
      ),
      people: data.people.filter((person) => person.divisionId !== divisionId),
    }
  }
}

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

function recountPeople(data: Data, people: AdminPerson[]): Data {
  const counts = new Map<string, number>()
  for (const person of people) counts.set(person.divisionId, (counts.get(person.divisionId) ?? 0) + 1)
  return {
    ...data,
    people: sortPeople(people, data.divisions),
    divisions: data.divisions.map((division) => {
      const peopleCount = counts.get(division.id) ?? 0
      return division.peopleCount === peopleCount ? division : { ...division, peopleCount }
    }),
  }
}

export function patchInsertPeople(
  created: ReadonlyArray<{ id: string; divisionId: string; name: string; roleTitle?: string | null; avatarUrl?: string | null }>,
  now = new Date(),
) {
  return (data: Data): Data => {
    const existing = new Set(data.people.map((person) => person.id))
    const fresh = created.filter((person) => !existing.has(person.id))
    if (fresh.length === 0) return data
    const timestamp = now.toISOString()
    const divisionName = new Map(data.divisions.map((division) => [division.id, division.name]))
    return recountPeople(data, [
      ...data.people,
      ...fresh.map((person) => ({
        id: person.id,
        divisionId: person.divisionId,
        divisionName: divisionName.get(person.divisionId) ?? 'Unknown',
        name: person.name,
        roleTitle: person.roleTitle ?? null,
        avatarUrl: person.avatarUrl ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
      })),
    ])
  }
}

export function patchUpdatePerson(
  personId: string,
  fields: { divisionId: string; name: string; roleTitle: string | null; avatarUrl: string | null },
) {
  return (data: Data): Data => {
    if (!data.people.some((person) => person.id === personId)) return data
    const divisionName = data.divisions.find((division) => division.id === fields.divisionId)?.name ?? 'Unknown'
    return recountPeople(
      data,
      data.people.map((person) => (person.id === personId ? { ...person, ...fields, divisionName } : person)),
    )
  }
}

export function patchDeletePerson(personId: string) {
  return (data: Data): Data => {
    if (!data.people.some((person) => person.id === personId)) return data
    return recountPeople(
      data,
      data.people.filter((person) => person.id !== personId),
    )
  }
}
