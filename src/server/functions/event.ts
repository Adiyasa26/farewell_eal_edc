import { createServerFn } from '@tanstack/react-start'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, getSqlClient, isDatabaseConfigured } from '@/db'
import {
  categories,
  divisions,
  people,
  sessionCategories,
  sessionNominations,
  sessionVoters,
} from '@/db/schema'
import { getEnvConfigStatus } from '@/lib/env'
import { gradeAllCategories, isResultsUnlocked } from '@/lib/grading'
import { decideResultsAccess, resolveResultsSessionId } from '@/lib/session-access'
import { getAuthContext, requireAuth } from '@/server/auth'
import {
  countEnabledSessionCategories,
  countEnabledSessionNominations,
  countSubmittedVoters,
  getActiveSession,
  getSessionById,
  getSessionVoterProfile,
  getSubmittedNominationsForUser,
  loadGradingInputs,
  toPublicSession,
  type PublicSession,
  type SubmittedNominationItem,
} from '@/server/db-helpers'

export interface BootstrapVoterProfile {
  clerkUserId: string
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  divisionId: string
  divisionName: string
  hasSubmitted: boolean
  submittedAt: string | null
}

export type BootstrapSession = Pick<
  PublicSession,
  | 'id'
  | 'name'
  | 'subtitle'
  | 'votingOpen'
  | 'resultsOpen'
  | 'resultsRevealAt'
  | 'resultsAccessMode'
  | 'isResultsOpen'
> & {
  hasResults: boolean
}

async function requireActiveSession() {
  const session = await getActiveSession()
  if (!session) {
    throw new Error('There is no active awards session right now. Please check back later.')
  }
  return session
}

export const getAppBootstrap = createServerFn({ method: 'GET' }).handler(async () => {
  const envStatus = getEnvConfigStatus()

  if (!isDatabaseConfigured()) {
    return {
      envStatus,
      user: null,
      isAdmin: false,
      adminOrgName: null as string | null,
      activeSession: null as BootstrapSession | null,
      voterProfile: null as BootstrapVoterProfile | null,
      hasCategories: false,
      submittedNominations: [] as SubmittedNominationItem[],
    }
  }

  const [authCtx, sessionRow] = await Promise.all([getAuthContext(), getActiveSession()])

  let activeSession: BootstrapSession | null = null
  let hasCategories = false
  let voterProfile: BootstrapVoterProfile | null = null
  let submittedNominations: SubmittedNominationItem[] = []

  if (sessionRow) {
    const session = toPublicSession(sessionRow)
    const [categoryCount, enabledVotesCount, profile] = await Promise.all([
      countEnabledSessionCategories(session.id),
      countEnabledSessionNominations(session.id),
      authCtx.isSignedIn && authCtx.userId
        ? getSessionVoterProfile(session.id, authCtx.userId)
        : Promise.resolve(null),
    ])
    const hasResults = enabledVotesCount > 0
    hasCategories = categoryCount > 0
    voterProfile = profile

    activeSession = {
      id: session.id,
      name: session.name,
      subtitle: session.subtitle,
      votingOpen: session.votingOpen,
      resultsOpen: session.resultsOpen,
      resultsRevealAt: session.resultsRevealAt,
      resultsAccessMode: session.resultsAccessMode,
      isResultsOpen: session.isResultsOpen && hasResults,
      hasResults,
    }

    if (profile?.hasSubmitted && authCtx.userId) {
      submittedNominations = await getSubmittedNominationsForUser(session.id, authCtx.userId)
    }
  }

  return {
    envStatus,
    user:
      authCtx.isSignedIn && authCtx.userId
        ? {
            userId: authCtx.userId,
            email: authCtx.email,
            displayName: authCtx.displayName,
            avatarUrl: authCtx.avatarUrl,
          }
        : null,
    isAdmin: authCtx.isAdmin,
    adminOrgName: authCtx.adminOrgName,
    activeSession,
    voterProfile,
    hasCategories,
    submittedNominations,
  }
})

/** Divisions belonging to the active session's nominee group, with people counts. */
export const getOnboardingDivisions = createServerFn({ method: 'GET' }).handler(async () => {
  if (!isDatabaseConfigured()) return []

  const session = await getActiveSession()
  if (!session || !session.nomineeGroupId) return []

  const db = getDb()
  const divisionRows = await db
    .select({
      id: divisions.id,
      name: divisions.name,
      description: divisions.description,
      sortOrder: divisions.sortOrder,
    })
    .from(divisions)
    .where(eq(divisions.groupId, session.nomineeGroupId))
    .orderBy(asc(divisions.sortOrder), asc(divisions.name))

  const divisionIds = divisionRows.map((division) => division.id)
  const peopleRows =
    divisionIds.length > 0
      ? await db
          .select({ divisionId: people.divisionId })
          .from(people)
          .where(inArray(people.divisionId, divisionIds))
      : []

  const peopleCountMap = new Map<string, number>()
  for (const row of peopleRows) {
    peopleCountMap.set(row.divisionId, (peopleCountMap.get(row.divisionId) ?? 0) + 1)
  }

  return divisionRows.map((division) => ({
    id: division.id,
    name: division.name,
    description: division.description,
    sortOrder: division.sortOrder,
    peopleCount: peopleCountMap.get(division.id) ?? 0,
  }))
})

const selectMyDivisionSchema = z.object({
  divisionId: z.string().uuid('Please select a valid division.'),
})

export const selectMyDivision = createServerFn({ method: 'POST' })
  .validator(selectMyDivisionSchema)
  .handler(async ({ data }) => {
    const authCtx = await requireAuth({ includeAdmin: false })
    const session = await requireActiveSession()
    if (!session.nomineeGroupId) {
      throw new Error('This awards session does not have a nominee group assigned yet.')
    }
    const db = getDb()

    const [division] = await db
      .select({ id: divisions.id, name: divisions.name })
      .from(divisions)
      .where(and(eq(divisions.id, data.divisionId), eq(divisions.groupId, session.nomineeGroupId)))
      .limit(1)

    if (!division) {
      throw new Error('Selected division is not part of this awards session.')
    }

    const existing = await getSessionVoterProfile(session.id, authCtx.userId)
    if (existing?.hasSubmitted) {
      throw new Error('You have already submitted your nominations. Division cannot be changed.')
    }

    const now = new Date()
    await db
      .insert(sessionVoters)
      .values({
        sessionId: session.id,
        clerkUserId: authCtx.userId,
        email: authCtx.email,
        displayName: authCtx.displayName,
        avatarUrl: authCtx.avatarUrl,
        divisionId: division.id,
        hasSubmitted: false,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [sessionVoters.sessionId, sessionVoters.clerkUserId],
        set: {
          email: authCtx.email,
          displayName: authCtx.displayName,
          avatarUrl: authCtx.avatarUrl,
          divisionId: division.id,
          updatedAt: now,
        },
        // Never move a voter whose ballot is already locked.
        setWhere: eq(sessionVoters.hasSubmitted, false),
      })

    return {
      clerkUserId: authCtx.userId,
      email: authCtx.email,
      displayName: authCtx.displayName,
      avatarUrl: authCtx.avatarUrl,
      divisionId: division.id,
      divisionName: division.name,
      hasSubmitted: false,
      submittedAt: null as string | null,
    }
  })

export const getNominationFormData = createServerFn({ method: 'GET' }).handler(async () => {
  const authCtx = await requireAuth({ includeProfile: false, includeAdmin: false })
  const session = await requireActiveSession()
  const db = getDb()

  const profile = await getSessionVoterProfile(session.id, authCtx.userId)
  if (!profile) {
    throw new Error('Please select your division before voting.')
  }

  const [categoryRows, divisionRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        title: categories.title,
        description: categories.description,
        emoji: categories.emoji,
        sortOrder: sessionCategories.sortOrder,
      })
      .from(sessionCategories)
      .innerJoin(categories, eq(sessionCategories.categoryId, categories.id))
      .where(and(eq(sessionCategories.sessionId, session.id), eq(sessionCategories.isEnabled, true)))
      .orderBy(asc(sessionCategories.sortOrder), asc(categories.title)),
    session.nomineeGroupId
      ? db
          .select({
            id: divisions.id,
            name: divisions.name,
            description: divisions.description,
            sortOrder: divisions.sortOrder,
          })
          .from(divisions)
          .where(eq(divisions.groupId, session.nomineeGroupId))
          .orderBy(asc(divisions.sortOrder), asc(divisions.name))
      : Promise.resolve([]),
  ])

  const divisionIds = divisionRows.map((division) => division.id)
  const peopleRows =
    divisionIds.length > 0
      ? await db
          .select()
          .from(people)
          .where(inArray(people.divisionId, divisionIds))
          .orderBy(asc(people.name))
      : []

  const peopleByDivision = new Map<
    string,
    Array<{ id: string; divisionId: string; name: string; roleTitle: string | null; avatarUrl: string | null }>
  >()
  for (const person of peopleRows) {
    const entry = {
      id: person.id,
      divisionId: person.divisionId,
      name: person.name,
      roleTitle: person.roleTitle,
      avatarUrl: person.avatarUrl,
    }
    const list = peopleByDivision.get(person.divisionId)
    if (list) list.push(entry)
    else peopleByDivision.set(person.divisionId, [entry])
  }

  const submittedNominations = profile.hasSubmitted
    ? await getSubmittedNominationsForUser(session.id, authCtx.userId)
    : []

  return {
    sessionId: session.id,
    eventName: session.name,
    eventSubtitle: session.subtitle,
    votingOpen: session.votingOpen,
    hasSubmitted: profile.hasSubmitted,
    submittedAt: profile.submittedAt,
    voterDivision: { id: profile.divisionId, name: profile.divisionName },
    categories: categoryRows,
    divisions: divisionRows.map((division) => ({
      ...division,
      people: peopleByDivision.get(division.id) ?? [],
    })),
    submittedNominations,
  }
})

const submitNominationsSchema = z.object({
  selections: z.array(
    z.object({
      categoryId: z.string().uuid('Invalid category ID.'),
      personId: z.string().uuid('Invalid nominee ID.'),
    }),
  ),
})

export const submitNominations = createServerFn({ method: 'POST' })
  .validator(submitNominationsSchema)
  .handler(async ({ data }) => {
    const authCtx = await requireAuth({ includeProfile: false, includeAdmin: false })
    const session = await requireActiveSession()
    const db = getDb()
    const sql = getSqlClient()

    const profile = await getSessionVoterProfile(session.id, authCtx.userId)
    if (!profile) {
      throw new Error('Please select your division before submitting nominations.')
    }
    if (profile.hasSubmitted) {
      throw new Error('You have already submitted your nominations.')
    }
    if (!session.votingOpen) {
      throw new Error('Voting is currently closed.')
    }
    if (!session.nomineeGroupId) {
      throw new Error('This awards session does not have a nominee group assigned yet.')
    }

    const enabledCategories = await db
      .select({ id: sessionCategories.categoryId })
      .from(sessionCategories)
      .where(and(eq(sessionCategories.sessionId, session.id), eq(sessionCategories.isEnabled, true)))

    if (enabledCategories.length === 0) {
      throw new Error('There are no active award categories available for voting.')
    }

    const enabledCategoryIds = new Set(enabledCategories.map((category) => category.id))
    const seenCategoryIds = new Set<string>()

    for (const selection of data.selections) {
      if (seenCategoryIds.has(selection.categoryId)) {
        throw new Error('Duplicate nomination detected. You may only pick one nominee per category.')
      }
      if (!enabledCategoryIds.has(selection.categoryId)) {
        throw new Error('One or more selected categories are invalid or no longer active.')
      }
      seenCategoryIds.add(selection.categoryId)
    }

    if (seenCategoryIds.size !== enabledCategoryIds.size) {
      throw new Error('Please select exactly one nominee for every active award category before submitting.')
    }

    const uniquePersonIds = Array.from(new Set(data.selections.map((selection) => selection.personId)))
    // Nominees must belong to a division in this session's nominee group.
    const validPeople =
      uniquePersonIds.length > 0
        ? await db
            .select({ id: people.id, divisionId: people.divisionId })
            .from(people)
            .innerJoin(divisions, eq(divisions.id, people.divisionId))
            .where(
              and(
                inArray(people.id, uniquePersonIds),
                eq(divisions.groupId, session.nomineeGroupId),
              ),
            )
        : []

    const personDivisionMap = new Map(validPeople.map((person) => [person.id, person.divisionId]))
    for (const selection of data.selections) {
      if (!personDivisionMap.has(selection.personId)) {
        throw new Error('One or more selected nominees could not be found in this session.')
      }
    }

    // Atomically claim the one-time submission lock before writing votes.
    const claimedRows = (await sql`
      UPDATE session_voters
      SET has_submitted = true, submitted_at = NOW(), updated_at = NOW()
      WHERE session_id = ${session.id}
        AND clerk_user_id = ${authCtx.userId}
        AND has_submitted = false
      RETURNING division_id, submitted_at
    `) as Array<{ division_id: string; submitted_at: Date | string }>

    if (claimedRows.length === 0) {
      throw new Error('You have already submitted your nominations.')
    }

    const lockedVoterDivisionId = claimedRows[0].division_id
    const submittedAtValue = claimedRows[0].submitted_at
    const submittedAtIso =
      submittedAtValue instanceof Date
        ? submittedAtValue.toISOString()
        : new Date(submittedAtValue).toISOString()

    try {
      const nominationRows = data.selections.map((selection) => ({
        sessionId: session.id,
        voterClerkUserId: authCtx.userId,
        voterDivisionId: lockedVoterDivisionId,
        categoryId: selection.categoryId,
        nomineePersonId: selection.personId,
        nomineeDivisionId: personDivisionMap.get(selection.personId)!,
      }))

      await db.insert(sessionNominations).values(nominationRows)

      return { success: true, submittedAt: submittedAtIso, count: nominationRows.length }
    } catch (error) {
      // Roll back the one-time lock if inserting nominations failed.
      await sql`
        UPDATE session_voters
        SET has_submitted = false, submitted_at = NULL, updated_at = NOW()
        WHERE session_id = ${session.id} AND clerk_user_id = ${authCtx.userId}
      `.catch(() => {
        // Best-effort rollback
      })
      throw error
    }
  })

const publicResultsSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    previewPresentation: z.boolean().optional(),
  })
  .optional()

export const getPublicResults = createServerFn({ method: 'GET' })
  .validator(publicResultsSchema)
  .handler(async ({ data }) => {
    const authCtx = await requireAuth({ includeProfile: false })
    const isAdmin = authCtx.isAdmin

    const activeSession = await getActiveSession()
    const targetId = resolveResultsSessionId({
      isAdmin,
      requestedSessionId: data?.sessionId ?? null,
      activeSessionId: activeSession?.id ?? null,
    })

    const session =
      targetId === null
        ? null
        : targetId === activeSession?.id
          ? activeSession
          : await getSessionById(targetId)

    if (!session) {
      return { status: 'no_session' as const, isAdmin }
    }

    const [totalCategories, totalSubmissions, enabledVotesCount] = await Promise.all([
      countEnabledSessionCategories(session.id),
      countSubmittedVoters(session.id),
      countEnabledSessionNominations(session.id),
    ])
    const resultsRevealAt = session.resultsRevealAt ? session.resultsRevealAt.toISOString() : null
    const base = {
      sessionId: session.id,
      eventName: session.name,
      eventSubtitle: session.subtitle,
      totalCategories,
      totalSubmissions,
    }

    const decision = decideResultsAccess({
      accessMode: session.resultsAccessMode,
      isAdmin,
      isUnlocked: isResultsUnlocked(session),
      hasResults: enabledVotesCount > 0,
      previewPresentation: data?.previewPresentation === true,
    })

    if (decision.kind === 'no_results') {
      return { status: 'no_results' as const, ...base, isAdmin }
    }

    if (decision.kind === 'big_screen_only') {
      return { status: 'big_screen_only' as const, ...base, isAdmin: false as const }
    }

    if (decision.kind === 'locked') {
      return { status: 'locked' as const, ...base, resultsRevealAt, isAdmin }
    }

    const { categoryInputs, voteInputs } = await loadGradingInputs(session.id, {
      onlyEnabledCategories: true,
    })
    const { results, summary } = gradeAllCategories(categoryInputs, voteInputs)

    return {
      status: 'open' as const,
      presentationMode: decision.presentationMode,
      ...base,
      resultsRevealAt,
      isAdmin,
      results,
      summary,
    }
  })
