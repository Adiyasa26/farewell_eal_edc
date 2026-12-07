import { createServerFn } from '@tanstack/react-start'
import { asc, count, eq, inArray } from 'drizzle-orm'
import { z } from 'zod'
import { getDb, getSqlClient, isDatabaseConfigured } from '@/db'
import {
  categories,
  divisions,
  nominations,
  people,
  voterProfiles,
} from '@/db/schema'
import { getEnvConfigStatus } from '@/lib/env'
import { gradeAllCategories, isResultsUnlocked } from '@/lib/grading'
import { getAuthContext, requireAuth } from '@/server/auth'
import {
  getOrEnsureEventSettings,
  getSubmittedNominationsForUser,
  loadGradingInputs,
  type PublicEventSettings,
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

export const getAppBootstrap = createServerFn({ method: 'GET' }).handler(
  async () => {
    const envStatus = getEnvConfigStatus()

    if (!isDatabaseConfigured()) {
      return {
        envStatus,
        user: null,
        isAdmin: false,
        adminOrgName: null as string | null,
        voterProfile: null as BootstrapVoterProfile | null,
        settings: null as PublicEventSettings | null,
        hasCategories: false,
        submittedNominations: [] as SubmittedNominationItem[],
      }
    }

    const db = getDb()
    const [authCtx, settingsRow, activeCategoryRows] = await Promise.all([
      getAuthContext(),
      getOrEnsureEventSettings(),
      db
        .select({ total: count() })
        .from(categories)
        .where(eq(categories.isActive, true)),
    ])

    const settings: PublicEventSettings = {
      eventName: settingsRow.eventName,
      eventSubtitle: settingsRow.eventSubtitle,
      votingOpen: settingsRow.votingOpen,
      resultsRevealAt: settingsRow.resultsRevealAt
        ? settingsRow.resultsRevealAt.toISOString()
        : null,
      isResultsOpen: isResultsUnlocked(settingsRow),
    }

    const hasCategories = (activeCategoryRows[0]?.total ?? 0) > 0

    let voterProfile: BootstrapVoterProfile | null = null
    let submittedNominations: SubmittedNominationItem[] = []

    if (authCtx.isSignedIn && authCtx.userId) {
      const [profileRow] = await db
        .select({
          clerkUserId: voterProfiles.clerkUserId,
          email: voterProfiles.email,
          displayName: voterProfiles.displayName,
          avatarUrl: voterProfiles.avatarUrl,
          divisionId: voterProfiles.divisionId,
          divisionName: divisions.name,
          hasSubmitted: voterProfiles.hasSubmitted,
          submittedAt: voterProfiles.submittedAt,
        })
        .from(voterProfiles)
        .innerJoin(divisions, eq(voterProfiles.divisionId, divisions.id))
        .where(eq(voterProfiles.clerkUserId, authCtx.userId))
        .limit(1)

      if (profileRow) {
        voterProfile = {
          ...profileRow,
          submittedAt: profileRow.submittedAt
            ? profileRow.submittedAt.toISOString()
            : null,
        }

        if (profileRow.hasSubmitted) {
          submittedNominations = await getSubmittedNominationsForUser(
            authCtx.userId,
          )
        }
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
      voterProfile,
      settings,
      hasCategories,
      submittedNominations,
    }
  },
)

export const getOnboardingDivisions = createServerFn({ method: 'GET' }).handler(
  async () => {
    if (!isDatabaseConfigured()) {
      return []
    }

    const db = getDb()
    const [divisionRows, peopleRows] = await Promise.all([
      db
        .select()
        .from(divisions)
        .orderBy(asc(divisions.sortOrder), asc(divisions.name)),
      db.select({ divisionId: people.divisionId }).from(people),
    ])

    const peopleCountMap = new Map<string, number>()
    for (const row of peopleRows) {
      peopleCountMap.set(
        row.divisionId,
        (peopleCountMap.get(row.divisionId) ?? 0) + 1,
      )
    }

    return divisionRows.map((div) => ({
      id: div.id,
      name: div.name,
      description: div.description,
      sortOrder: div.sortOrder,
      peopleCount: peopleCountMap.get(div.id) ?? 0,
    }))
  },
)

const selectMyDivisionSchema = z.object({
  divisionId: z.string().uuid('Please select a valid division.'),
})

export const selectMyDivision = createServerFn({ method: 'POST' })
  .validator(selectMyDivisionSchema)
  .handler(async ({ data }) => {
    const authCtx = await requireAuth()
    const db = getDb()

    const [division] = await db
      .select()
      .from(divisions)
      .where(eq(divisions.id, data.divisionId))
      .limit(1)

    if (!division) {
      throw new Error('Selected division does not exist.')
    }

    const [existingProfile] = await db
      .select()
      .from(voterProfiles)
      .where(eq(voterProfiles.clerkUserId, authCtx.userId))
      .limit(1)

    if (existingProfile?.hasSubmitted) {
      throw new Error(
        'You have already submitted your nominations. Division cannot be changed.',
      )
    }

    const now = new Date()

    await db
      .insert(voterProfiles)
      .values({
        clerkUserId: authCtx.userId,
        email: authCtx.email,
        displayName: authCtx.displayName,
        avatarUrl: authCtx.avatarUrl,
        divisionId: division.id,
        hasSubmitted: false,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: voterProfiles.clerkUserId,
        set: {
          email: authCtx.email,
          displayName: authCtx.displayName,
          avatarUrl: authCtx.avatarUrl,
          divisionId: division.id,
          updatedAt: now,
        },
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

export const getNominationFormData = createServerFn({ method: 'GET' }).handler(
  async () => {
    const authCtx = await requireAuth()
    const db = getDb()

    const [profileRow] = await db
      .select({
        clerkUserId: voterProfiles.clerkUserId,
        email: voterProfiles.email,
        displayName: voterProfiles.displayName,
        avatarUrl: voterProfiles.avatarUrl,
        divisionId: voterProfiles.divisionId,
        divisionName: divisions.name,
        hasSubmitted: voterProfiles.hasSubmitted,
        submittedAt: voterProfiles.submittedAt,
      })
      .from(voterProfiles)
      .innerJoin(divisions, eq(voterProfiles.divisionId, divisions.id))
      .where(eq(voterProfiles.clerkUserId, authCtx.userId))
      .limit(1)

    if (!profileRow) {
      throw new Error('Please select your division before voting.')
    }

    const [settingsRow, activeCategories, divisionRows, peopleRows] =
      await Promise.all([
        getOrEnsureEventSettings(),
        db
          .select()
          .from(categories)
          .where(eq(categories.isActive, true))
          .orderBy(asc(categories.sortOrder), asc(categories.createdAt)),
        db
          .select()
          .from(divisions)
          .orderBy(asc(divisions.sortOrder), asc(divisions.name)),
        db.select().from(people).orderBy(asc(people.name)),
      ])

    const peopleByDivision = new Map<
      string,
      Array<{
        id: string
        divisionId: string
        name: string
        roleTitle: string | null
        avatarUrl: string | null
      }>
    >()

    for (const person of peopleRows) {
      const list = peopleByDivision.get(person.divisionId)
      const entry = {
        id: person.id,
        divisionId: person.divisionId,
        name: person.name,
        roleTitle: person.roleTitle,
        avatarUrl: person.avatarUrl,
      }
      if (list) {
        list.push(entry)
      } else {
        peopleByDivision.set(person.divisionId, [entry])
      }
    }

    const submittedNominations = profileRow.hasSubmitted
      ? await getSubmittedNominationsForUser(authCtx.userId)
      : []

    return {
      eventName: settingsRow.eventName,
      eventSubtitle: settingsRow.eventSubtitle,
      votingOpen: settingsRow.votingOpen,
      hasSubmitted: profileRow.hasSubmitted,
      submittedAt: profileRow.submittedAt
        ? profileRow.submittedAt.toISOString()
        : null,
      voterDivision: {
        id: profileRow.divisionId,
        name: profileRow.divisionName,
      },
      categories: activeCategories.map((cat) => ({
        id: cat.id,
        title: cat.title,
        description: cat.description,
        emoji: cat.emoji,
        sortOrder: cat.sortOrder,
      })),
      divisions: divisionRows.map((div) => ({
        id: div.id,
        name: div.name,
        description: div.description,
        sortOrder: div.sortOrder,
        people: peopleByDivision.get(div.id) ?? [],
      })),
      submittedNominations,
    }
  },
)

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
    const authCtx = await requireAuth()
    const db = getDb()
    const sql = getSqlClient()

    const [profile] = await db
      .select()
      .from(voterProfiles)
      .where(eq(voterProfiles.clerkUserId, authCtx.userId))
      .limit(1)

    if (!profile) {
      throw new Error('Please select your division before submitting nominations.')
    }

    if (profile.hasSubmitted) {
      throw new Error('You have already submitted your nominations.')
    }

    const settingsRow = await getOrEnsureEventSettings()
    if (!settingsRow.votingOpen) {
      throw new Error('Voting is currently closed.')
    }

    const activeCategories = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.isActive, true))

    if (activeCategories.length === 0) {
      throw new Error('There are no active award categories available for voting.')
    }

    const activeCategoryIdSet = new Set(activeCategories.map((c) => c.id))
    const seenCategoryIds = new Set<string>()

    for (const selection of data.selections) {
      if (seenCategoryIds.has(selection.categoryId)) {
        throw new Error(
          'Duplicate nomination detected. You may only pick one nominee per category.',
        )
      }
      if (!activeCategoryIdSet.has(selection.categoryId)) {
        throw new Error(
          'One or more selected categories are invalid or no longer active.',
        )
      }
      seenCategoryIds.add(selection.categoryId)
    }

    if (seenCategoryIds.size !== activeCategoryIdSet.size) {
      throw new Error(
        'Please select exactly one nominee for every active award category before submitting.',
      )
    }

    const uniquePersonIds = Array.from(
      new Set(data.selections.map((s) => s.personId)),
    )

    const validPeople = await db
      .select({
        id: people.id,
        divisionId: people.divisionId,
      })
      .from(people)
      .where(inArray(people.id, uniquePersonIds))

    const personDivisionMap = new Map(
      validPeople.map((person) => [person.id, person.divisionId]),
    )

    for (const selection of data.selections) {
      if (!personDivisionMap.has(selection.personId)) {
        throw new Error('One or more selected nominees could not be found.')
      }
    }

    // Atomically claim the one-time submission lock before writing votes
    const claimedRows = (await sql`
      UPDATE voter_profiles
      SET has_submitted = true, submitted_at = NOW(), updated_at = NOW()
      WHERE clerk_user_id = ${authCtx.userId} AND has_submitted = false
      RETURNING clerk_user_id, division_id, submitted_at
    `) as Array<{
      clerk_user_id: string
      division_id: string
      submitted_at: Date | string
    }>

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
        voterClerkUserId: authCtx.userId,
        voterDivisionId: lockedVoterDivisionId,
        categoryId: selection.categoryId,
        nomineePersonId: selection.personId,
        nomineeDivisionId: personDivisionMap.get(selection.personId)!,
      }))

      await db.insert(nominations).values(nominationRows)

      return {
        success: true,
        submittedAt: submittedAtIso,
        count: nominationRows.length,
      }
    } catch (error) {
      // Roll back the one-time lock if inserting nominations failed
      await sql`
        UPDATE voter_profiles
        SET has_submitted = false, submitted_at = NULL, updated_at = NOW()
        WHERE clerk_user_id = ${authCtx.userId}
      `.catch(() => {
        // Best-effort rollback
      })

      throw error
    }
  })

export const getPublicResults = createServerFn({ method: 'GET' }).handler(
  async () => {
    const authCtx = await requireAuth()
    const db = getDb()

    const [settingsRow, activeCategoryCountRows, submissionCountRows] =
      await Promise.all([
        getOrEnsureEventSettings(),
        db
          .select({ total: count() })
          .from(categories)
          .where(eq(categories.isActive, true)),
        db
          .select({ total: count() })
          .from(voterProfiles)
          .where(eq(voterProfiles.hasSubmitted, true)),
      ])

    const totalCategories = activeCategoryCountRows[0]?.total ?? 0
    const totalSubmissions = submissionCountRows[0]?.total ?? 0
    const resultsRevealAt = settingsRow.resultsRevealAt
      ? settingsRow.resultsRevealAt.toISOString()
      : null

    const isOpen = isResultsUnlocked(settingsRow)

    if (!isOpen) {
      return {
        isOpen: false as const,
        eventName: settingsRow.eventName,
        eventSubtitle: settingsRow.eventSubtitle,
        resultsRevealAt,
        totalCategories,
        totalSubmissions,
        isAdmin: authCtx.isAdmin,
      }
    }

    const { categoryInputs, voteInputs } = await loadGradingInputs({
      onlyActiveCategories: true,
    })
    const { results, summary } = gradeAllCategories(categoryInputs, voteInputs)

    return {
      isOpen: true as const,
      eventName: settingsRow.eventName,
      eventSubtitle: settingsRow.eventSubtitle,
      resultsRevealAt,
      totalCategories,
      totalSubmissions,
      isAdmin: authCtx.isAdmin,
      results,
      summary,
    }
  },
)
