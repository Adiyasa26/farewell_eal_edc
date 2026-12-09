import { createServerFn } from '@tanstack/react-start'
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { z } from 'zod'
import { getDb } from '@/db'
import {
  DEFAULT_SESSION_SUBTITLE,
  categories,
  divisions,
  nomineeGroups,
  people,
  sessionCategories,
  sessionNominations,
  sessionVoters,
  sessions,
} from '@/db/schema'
import { gradeAllCategories, gradeCategory, type CategoryInput, type VoteInput } from '@/lib/grading'
import {
  canChangeSessionNomineeGroup,
  canDeleteNomineeGroup,
  planDivisionPeopleMerge,
} from '@/lib/nominee-groups'
import { RESULTS_ACCESS_MODES, isUuid, type ResultsAccessMode } from '@/lib/session-access'
import { requireAdmin } from '@/server/auth'
import {
  buildAllCategoriesSetupRows,
  countEnabledSessionNominations,
  ensureDefaultSessionIfEmpty,
  ensureLegacyDivisionsBackfilled,
  extractPgErrorCode,
  getSessionById,
  loadGradingInputs,
  runBatch,
  toPublicSession,
} from '@/server/db-helpers'

const uuid = () => z.string().uuid()

async function requireSession(id: string) {
  const session = await getSessionById(id)
  if (!session) throw new Error('Session not found. It may have been deleted.')
  return session
}

async function requireNomineeGroup(id: string) {
  const db = getDb()
  const [group] = await db
    .select()
    .from(nomineeGroups)
    .where(eq(nomineeGroups.id, id))
    .limit(1)
  if (!group) throw new Error('Nominee group not found. It may have been deleted.')
  return group
}

function countBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, number> {
  const map = new Map<string, number>()
  for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + 1)
  return map
}

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const row of rows) {
    const k = key(row)
    const list = map.get(k)
    if (list) list.push(row)
    else map.set(k, [row])
  }
  return map
}

// ---------------------------------------------------------------------------
// Admin Loaders (6 focused endpoints)
// ---------------------------------------------------------------------------

/** 1. Lightweight shell metadata: admin org, live session badge, sidebar counts. */
export const getAdminShellData = createServerFn({ method: 'GET' }).handler(async () => {
  const admin = await requireAdmin({ includeProfile: false })
  const db = getDb()

  const [
    [sessionsRow],
    [initialGroupsRow],
    [divisionsRow],
    [peopleRow],
    [categoriesRow],
    [liveSessionRow],
  ] = await Promise.all([
    db.select({ total: count() }).from(sessions),
    db.select({ total: count() }).from(nomineeGroups),
    db.select({ total: count() }).from(divisions),
    db.select({ total: count() }).from(people),
    db.select({ total: count() }).from(categories),
    db
      .select({ id: sessions.id, name: sessions.name })
      .from(sessions)
      .where(eq(sessions.isActive, true))
      .limit(1),
  ])

  let nomineeGroupsCount = initialGroupsRow?.total ?? 0
  const divisionsCount = divisionsRow?.total ?? 0

  if (nomineeGroupsCount === 0 && divisionsCount > 0) {
    await ensureLegacyDivisionsBackfilled()
    const [refreshedGroupsRow] = await db.select({ total: count() }).from(nomineeGroups)
    nomineeGroupsCount = refreshedGroupsRow?.total ?? 0
  }

  return {
    adminOrg: {
      id: admin.adminOrgId,
      name: admin.adminOrgName,
      slug: admin.adminOrgSlug,
    },
    liveSession: liveSessionRow
      ? { id: liveSessionRow.id, name: liveSessionRow.name }
      : null,
    counts: {
      sessions: sessionsRow?.total ?? 0,
      nomineeGroups: nomineeGroupsCount,
      divisions: divisionsCount,
      people: peopleRow?.total ?? 0,
      categories: categoriesRow?.total ?? 0,
    },
  }
})

/** 2. Sessions hub: all sessions with stats + available nominee groups. */
export const getAdminSessionsHubData = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin({ includeProfile: false })
  const db = getDb()

  const [
    initialSessionRows,
    initialNomineeGroupRows,
    initialDivisionRows,
    peopleRows,
    categoryRows,
    initialSessionCategoryRows,
    voterStats,
    nominationRows,
  ] = await Promise.all([
    db.select().from(sessions).orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
    db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
    db
      .select({ id: divisions.id, groupId: divisions.groupId, name: divisions.name })
      .from(divisions),
    db
      .select({
        id: people.id,
        divisionId: people.divisionId,
        name: people.name,
        roleTitle: people.roleTitle,
        avatarUrl: people.avatarUrl,
      })
      .from(people),
    db
      .select({
        id: categories.id,
        title: categories.title,
        description: categories.description,
        emoji: categories.emoji,
      })
      .from(categories),
    db.select().from(sessionCategories),
    db
      .select({
        sessionId: sessionVoters.sessionId,
        voters: count(),
        submitted: sql<number>`count(*) filter (where ${sessionVoters.hasSubmitted})`.mapWith(Number),
      })
      .from(sessionVoters)
      .groupBy(sessionVoters.sessionId),
    db
      .select({
        sessionId: sessionNominations.sessionId,
        categoryId: sessionNominations.categoryId,
        nomineePersonId: sessionNominations.nomineePersonId,
        nomineeDivisionId: sessionNominations.nomineeDivisionId,
        voterDivisionId: sessionNominations.voterDivisionId,
      })
      .from(sessionNominations),
  ])

  let sessionRows = initialSessionRows
  let nomineeGroupRows = initialNomineeGroupRows
  let divisionRows = initialDivisionRows
  let sessionCategoryRows = initialSessionCategoryRows

  if (sessionRows.length === 0) {
    await ensureDefaultSessionIfEmpty()
    ;[sessionRows, nomineeGroupRows, divisionRows, sessionCategoryRows] = await Promise.all([
      db.select().from(sessions).orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
      db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
      db
        .select({ id: divisions.id, groupId: divisions.groupId, name: divisions.name })
        .from(divisions),
      db.select().from(sessionCategories),
    ])
  } else if (nomineeGroupRows.length === 0 && divisionRows.length > 0) {
    await ensureLegacyDivisionsBackfilled()
    ;[sessionRows, nomineeGroupRows, divisionRows] = await Promise.all([
      db.select().from(sessions).orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
      db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
      db
        .select({ id: divisions.id, groupId: divisions.groupId, name: divisions.name })
        .from(divisions),
    ])
  }

  const groupNameById = new Map(nomineeGroupRows.map((g) => [g.id, g.name]))
  const divisionNameById = new Map(divisionRows.map((d) => [d.id, d.name]))
  const peopleCountByDivision = countBy(peopleRows, (p) => p.divisionId)
  const personById = new Map(peopleRows.map((p) => [p.id, p]))
  const categoryById = new Map(categoryRows.map((c) => [c.id, c]))

  const divisionsCountByGroup = new Map<string, number>()
  const peopleCountByGroup = new Map<string, number>()
  for (const division of divisionRows) {
    if (!division.groupId) continue
    divisionsCountByGroup.set(
      division.groupId,
      (divisionsCountByGroup.get(division.groupId) ?? 0) + 1,
    )
    peopleCountByGroup.set(
      division.groupId,
      (peopleCountByGroup.get(division.groupId) ?? 0) +
        (peopleCountByDivision.get(division.id) ?? 0),
    )
  }

  const voterStatsBySession = new Map(voterStats.map((row) => [row.sessionId, row]))
  const sessionCategoriesBySession = groupBy(sessionCategoryRows, (row) => row.sessionId)
  const nominationsBySession = groupBy(nominationRows, (row) => row.sessionId)

  const sessionList = sessionRows.map((row) => {
    const stats = voterStatsBySession.get(row.id)
    const scRows = sessionCategoriesBySession.get(row.id) ?? []
    const enabledScRows = scRows.filter((sc) => sc.isEnabled)
    const enabledCategoryIds = new Set(enabledScRows.map((sc) => sc.categoryId))

    const rawNoms = nominationsBySession.get(row.id) ?? []
    const enabledNoms = rawNoms.filter((nom) => enabledCategoryIds.has(nom.categoryId))
    const votesCount = enabledNoms.length
    const hasResults = votesCount > 0

    let pendingTiebreaksCount = 0
    if (votesCount > 0) {
      const categoryInputs: CategoryInput[] = enabledScRows.flatMap((sc) => {
        const cat = categoryById.get(sc.categoryId)
        if (!cat) return []
        return [
          {
            id: sc.categoryId,
            title: cat.title,
            description: cat.description,
            emoji: cat.emoji,
            sortOrder: sc.sortOrder,
            isActive: sc.isEnabled,
            adminTiebreakWinnerPersonId: sc.adminTiebreakWinnerPersonId,
            adminTiebreakNote: sc.adminTiebreakNote,
            adminTiebreakDecidedBy: sc.adminTiebreakDecidedBy,
            adminTiebreakDecidedAt: sc.adminTiebreakDecidedAt
              ? sc.adminTiebreakDecidedAt.toISOString()
              : null,
          },
        ]
      })

      const voteInputs: VoteInput[] = []
      for (const nom of enabledNoms) {
        const person = personById.get(nom.nomineePersonId)
        const nomineeDivisionName = divisionNameById.get(nom.nomineeDivisionId)
        if (!person || nomineeDivisionName === undefined) continue
        voteInputs.push({
          categoryId: nom.categoryId,
          nomineePersonId: nom.nomineePersonId,
          nomineeName: person.name,
          nomineeRoleTitle: person.roleTitle,
          nomineeAvatarUrl: person.avatarUrl,
          nomineeDivisionId: nom.nomineeDivisionId,
          nomineeDivisionName,
          voterDivisionId: nom.voterDivisionId,
        })
      }

      pendingTiebreaksCount = gradeAllCategories(categoryInputs, voteInputs).summary.pendingTiebreaksCount
    }

    const publicSession = toPublicSession(row)
    return {
      ...publicSession,
      isResultsOpen: publicSession.isResultsOpen && hasResults,
      nomineeGroupName: row.nomineeGroupId
        ? (groupNameById.get(row.nomineeGroupId) ?? null)
        : null,
      categoriesCount: scRows.length,
      enabledCategoriesCount: enabledScRows.length,
      divisionsCount: row.nomineeGroupId
        ? (divisionsCountByGroup.get(row.nomineeGroupId) ?? 0)
        : 0,
      nomineesCount: row.nomineeGroupId
        ? (peopleCountByGroup.get(row.nomineeGroupId) ?? 0)
        : 0,
      votersCount: stats?.voters ?? 0,
      submissionsCount: stats?.submitted ?? 0,
      votesCount,
      hasResults,
      pendingTiebreaksCount,
    }
  })

  return {
    sessions: sessionList,
    nomineeGroups: nomineeGroupRows.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      divisionsCount: divisionsCountByGroup.get(g.id) ?? 0,
      peopleCount: peopleCountByGroup.get(g.id) ?? 0,
    })),
  }
})

/** 3. Nominee groups list with counts and referencing sessions. */
export const getAdminNomineeGroupsData = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin({ includeProfile: false })
  const db = getDb()

  const [initialGroupRows, initialDivisionRows, peopleRows, initialSessionRows] = await Promise.all([
    db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
    db.select({ id: divisions.id, groupId: divisions.groupId }).from(divisions),
    db.select({ id: people.id, divisionId: people.divisionId }).from(people),
    db
      .select({
        id: sessions.id,
        name: sessions.name,
        isActive: sessions.isActive,
        nomineeGroupId: sessions.nomineeGroupId,
      })
      .from(sessions)
      .orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
  ])

  let groupRows = initialGroupRows
  let divisionRows = initialDivisionRows
  let sessionRows = initialSessionRows

  if (groupRows.length === 0 && divisionRows.length > 0) {
    await ensureLegacyDivisionsBackfilled()
    ;[groupRows, divisionRows, sessionRows] = await Promise.all([
      db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
      db.select({ id: divisions.id, groupId: divisions.groupId }).from(divisions),
      db
        .select({
          id: sessions.id,
          name: sessions.name,
          isActive: sessions.isActive,
          nomineeGroupId: sessions.nomineeGroupId,
        })
        .from(sessions)
        .orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
    ])
  }

  const peopleCountByDivision = countBy(peopleRows, (p) => p.divisionId)
  const divisionsCountByGroup = new Map<string, number>()
  const peopleCountByGroup = new Map<string, number>()
  for (const division of divisionRows) {
    if (!division.groupId) continue
    divisionsCountByGroup.set(
      division.groupId,
      (divisionsCountByGroup.get(division.groupId) ?? 0) + 1,
    )
    peopleCountByGroup.set(
      division.groupId,
      (peopleCountByGroup.get(division.groupId) ?? 0) +
        (peopleCountByDivision.get(division.id) ?? 0),
    )
  }

  const sessionsByGroup = new Map<string, Array<{ id: string; name: string; isActive: boolean }>>()
  for (const session of sessionRows) {
    if (!session.nomineeGroupId) continue
    const entry = { id: session.id, name: session.name, isActive: session.isActive }
    const list = sessionsByGroup.get(session.nomineeGroupId)
    if (list) list.push(entry)
    else sessionsByGroup.set(session.nomineeGroupId, [entry])
  }

  return {
    groups: groupRows.map((g) => {
      const attachedSessions = sessionsByGroup.get(g.id) ?? []
      return {
        id: g.id,
        name: g.name,
        description: g.description,
        divisionsCount: divisionsCountByGroup.get(g.id) ?? 0,
        peopleCount: peopleCountByGroup.get(g.id) ?? 0,
        sessionsCount: attachedSessions.length,
        sessions: attachedSessions,
        createdAt: g.createdAt.toISOString(),
        updatedAt: g.updatedAt.toISOString(),
      }
    }),
  }
})

/** 4. Single nominee group detail: divisions, people, sessions, and copy targets. */
export const getAdminNomineeGroupData = createServerFn({ method: 'GET' })
  .validator(z.object({ groupId: z.string() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    if (!isUuid(data.groupId)) return null

    const db = getDb()

    const [[group], groupSessions, allGroupRows, allDivisionRows] = await Promise.all([
      db.select().from(nomineeGroups).where(eq(nomineeGroups.id, data.groupId)).limit(1),
      db
        .select({ id: sessions.id, name: sessions.name, isActive: sessions.isActive })
        .from(sessions)
        .where(eq(sessions.nomineeGroupId, data.groupId))
        .orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
      db
        .select({ id: nomineeGroups.id, name: nomineeGroups.name })
        .from(nomineeGroups)
        .orderBy(asc(nomineeGroups.name)),
      db.select().from(divisions).orderBy(asc(divisions.sortOrder), asc(divisions.name)),
    ])

    if (!group) return null

    const groupDivisions = allDivisionRows.filter((d) => d.groupId === group.id)
    const groupDivisionIds = groupDivisions.map((d) => d.id)

    const [groupPeople, voterCounts] =
      groupDivisionIds.length > 0
        ? await Promise.all([
            db
              .select()
              .from(people)
              .where(inArray(people.divisionId, groupDivisionIds))
              .orderBy(asc(people.name)),
            db
              .select({ divisionId: sessionVoters.divisionId, total: count() })
              .from(sessionVoters)
              .where(inArray(sessionVoters.divisionId, groupDivisionIds))
              .groupBy(sessionVoters.divisionId),
          ])
        : [[], []]

    const peopleCountByDivision = countBy(groupPeople, (p) => p.divisionId)
    const voterCountByDivision = new Map(voterCounts.map((row) => [row.divisionId, row.total]))
    const divisionNameMap = new Map(groupDivisions.map((d) => [d.id, d.name]))
    const divisionSortMap = new Map(groupDivisions.map((d) => [d.id, d.sortOrder]))

    const divisionsByGroup = new Map<string, Array<{ id: string; name: string }>>()
    for (const d of allDivisionRows) {
      if (!d.groupId) continue
      const entry = { id: d.id, name: d.name }
      const list = divisionsByGroup.get(d.groupId)
      if (list) list.push(entry)
      else divisionsByGroup.set(d.groupId, [entry])
    }

    const sortedPeople = [...groupPeople]
      .sort((a, b) => {
        const orderDiff =
          (divisionSortMap.get(a.divisionId) ?? 0) - (divisionSortMap.get(b.divisionId) ?? 0)
        if (orderDiff !== 0) return orderDiff
        const nameDiff = (divisionNameMap.get(a.divisionId) ?? '').localeCompare(
          divisionNameMap.get(b.divisionId) ?? '',
        )
        if (nameDiff !== 0) return nameDiff
        return a.name.localeCompare(b.name)
      })
      .map((p) => ({
        id: p.id,
        divisionId: p.divisionId,
        divisionName: divisionNameMap.get(p.divisionId) ?? 'Unknown',
        name: p.name,
        roleTitle: p.roleTitle,
        avatarUrl: p.avatarUrl,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }))

    return {
      group: {
        id: group.id,
        name: group.name,
        description: group.description,
        sessions: groupSessions,
        createdAt: group.createdAt.toISOString(),
        updatedAt: group.updatedAt.toISOString(),
      },
      divisions: groupDivisions.map((d) => ({
        id: d.id,
        groupId: d.groupId ?? group.id,
        name: d.name,
        description: d.description,
        sortOrder: d.sortOrder,
        peopleCount: peopleCountByDivision.get(d.id) ?? 0,
        voterCount: voterCountByDivision.get(d.id) ?? 0,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
      people: sortedPeople,
      allGroups: allGroupRows.map((g) => ({
        id: g.id,
        name: g.name,
        divisions: divisionsByGroup.get(g.id) ?? [],
      })),
    }
  })

/** 5. Reusable award categories library with usage counts. */
export const getAdminCategoriesLibraryData = createServerFn({ method: 'GET' }).handler(async () => {
  await requireAdmin({ includeProfile: false })
  const db = getDb()

  const [categoryRows, usageRows] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.createdAt)),
    db
      .select({ categoryId: sessionCategories.categoryId, total: count() })
      .from(sessionCategories)
      .groupBy(sessionCategories.categoryId),
  ])

  const usageByCategory = new Map(usageRows.map((row) => [row.categoryId, row.total]))

  return {
    categories: categoryRows.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      emoji: c.emoji,
      sortOrder: c.sortOrder,
      usageCount: usageByCategory.get(c.id) ?? 0,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
  }
})

/** 6. Focused session workspace loader: session details, ballot, nominees, turnout, results. */
export const getAdminSessionData = createServerFn({ method: 'GET' })
  .validator(z.object({ sessionId: z.string() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    if (!isUuid(data.sessionId)) return null

    const db = getDb()

    const [
      initialSessionRow,
      initialAllSessions,
      initialNomineeGroups,
      initialDivisions,
      allPeople,
      allCategories,
      allSessionCategories,
      selectedVoters,
      selectedNominations,
    ] = await Promise.all([
      getSessionById(data.sessionId),
      db
        .select({
          id: sessions.id,
          name: sessions.name,
          subtitle: sessions.subtitle,
          isActive: sessions.isActive,
          nomineeGroupId: sessions.nomineeGroupId,
        })
        .from(sessions)
        .orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
      db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
      db.select().from(divisions).orderBy(asc(divisions.sortOrder), asc(divisions.name)),
      db.select().from(people).orderBy(asc(people.name)),
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.createdAt)),
      db.select().from(sessionCategories),
      db
        .select({ divisionId: sessionVoters.divisionId, hasSubmitted: sessionVoters.hasSubmitted })
        .from(sessionVoters)
        .where(eq(sessionVoters.sessionId, data.sessionId)),
      db
        .select({
          categoryId: sessionNominations.categoryId,
          nomineePersonId: sessionNominations.nomineePersonId,
          nomineeDivisionId: sessionNominations.nomineeDivisionId,
          voterDivisionId: sessionNominations.voterDivisionId,
        })
        .from(sessionNominations)
        .where(eq(sessionNominations.sessionId, data.sessionId)),
    ])

    if (!initialSessionRow) return null

    let sessionRow = initialSessionRow
    let allSessionsRows = initialAllSessions
    let allNomineeGroups = initialNomineeGroups
    let allDivisions = initialDivisions

    if (allNomineeGroups.length === 0 && allDivisions.length > 0) {
      await ensureLegacyDivisionsBackfilled()
      const [refreshedSession, refreshedSessions, refreshedGroups, refreshedDivisions] =
        await Promise.all([
          getSessionById(data.sessionId),
          db
            .select({
              id: sessions.id,
              name: sessions.name,
              subtitle: sessions.subtitle,
              isActive: sessions.isActive,
              nomineeGroupId: sessions.nomineeGroupId,
            })
            .from(sessions)
            .orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
          db.select().from(nomineeGroups).orderBy(asc(nomineeGroups.name)),
          db.select().from(divisions).orderBy(asc(divisions.sortOrder), asc(divisions.name)),
        ])
      if (!refreshedSession) return null
      sessionRow = refreshedSession
      allSessionsRows = refreshedSessions
      allNomineeGroups = refreshedGroups
      allDivisions = refreshedDivisions
    }

    const categoryById = new Map(allCategories.map((c) => [c.id, c]))
    const categoryUsage = countBy(allSessionCategories, (row) => row.categoryId)
    const categoryCountBySession = countBy(allSessionCategories, (row) => row.sessionId)
    const peopleCountByDivision = countBy(allPeople, (p) => p.divisionId)
    const divisionNameMap = new Map(allDivisions.map((d) => [d.id, d.name]))
    const divisionSortMap = new Map(allDivisions.map((d) => [d.id, d.sortOrder]))
    const personById = new Map(allPeople.map((p) => [p.id, p]))

    const divisionsCountByGroup = new Map<string, number>()
    const peopleCountByGroup = new Map<string, number>()
    for (const d of allDivisions) {
      if (!d.groupId) continue
      divisionsCountByGroup.set(d.groupId, (divisionsCountByGroup.get(d.groupId) ?? 0) + 1)
      peopleCountByGroup.set(
        d.groupId,
        (peopleCountByGroup.get(d.groupId) ?? 0) + (peopleCountByDivision.get(d.id) ?? 0),
      )
    }

    const sessionCategoryList = allSessionCategories
      .filter((row) => row.sessionId === sessionRow.id)
      .flatMap((row) => {
        const category = categoryById.get(row.categoryId)
        if (!category) return []
        return [
          {
            sessionCategoryId: row.id,
            categoryId: row.categoryId,
            title: category.title,
            description: category.description,
            emoji: category.emoji,
            sortOrder: row.sortOrder,
            isEnabled: row.isEnabled,
            adminTiebreakWinnerPersonId: row.adminTiebreakWinnerPersonId,
            adminTiebreakNote: row.adminTiebreakNote,
            adminTiebreakDecidedBy: row.adminTiebreakDecidedBy,
            adminTiebreakDecidedAt: row.adminTiebreakDecidedAt
              ? row.adminTiebreakDecidedAt.toISOString()
              : null,
          },
        ]
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title))

    const selectedCategoryIds = new Set(sessionCategoryList.map((row) => row.categoryId))

    const categoryInputs: CategoryInput[] = sessionCategoryList
      .filter((row) => row.isEnabled)
      .map((row) => ({
        id: row.categoryId,
        title: row.title,
        description: row.description,
        emoji: row.emoji,
        sortOrder: row.sortOrder,
        isActive: row.isEnabled,
        adminTiebreakWinnerPersonId: row.adminTiebreakWinnerPersonId,
        adminTiebreakNote: row.adminTiebreakNote,
        adminTiebreakDecidedBy: row.adminTiebreakDecidedBy,
        adminTiebreakDecidedAt: row.adminTiebreakDecidedAt,
      }))

    const enabledCategoryIdSet = new Set(categoryInputs.map((row) => row.id))
    const voteInputs: VoteInput[] = []
    let enabledVotesCount = 0
    for (const nom of selectedNominations) {
      if (!enabledCategoryIdSet.has(nom.categoryId)) continue
      enabledVotesCount += 1
      const person = personById.get(nom.nomineePersonId)
      const nomineeDivisionName = divisionNameMap.get(nom.nomineeDivisionId)
      if (!person || nomineeDivisionName === undefined) continue
      voteInputs.push({
        categoryId: nom.categoryId,
        nomineePersonId: nom.nomineePersonId,
        nomineeName: person.name,
        nomineeRoleTitle: person.roleTitle,
        nomineeAvatarUrl: person.avatarUrl,
        nomineeDivisionId: nom.nomineeDivisionId,
        nomineeDivisionName,
        voterDivisionId: nom.voterDivisionId,
      })
    }

    const { results, summary } = gradeAllCategories(categoryInputs, voteInputs)

    const assignedGroup = sessionRow.nomineeGroupId
      ? (allNomineeGroups.find((g) => g.id === sessionRow.nomineeGroupId) ?? null)
      : null

    const sessionDivisionsList = assignedGroup
      ? allDivisions.filter((d) => d.groupId === assignedGroup.id)
      : []
    const sessionDivisionIdSet = new Set(sessionDivisionsList.map((d) => d.id))

    const voterCountByDivision = countBy(selectedVoters, (row) => row.divisionId)
    const submittedCountByDivision = countBy(
      selectedVoters.filter((row) => row.hasSubmitted),
      (row) => row.divisionId,
    )

    const sessionPeopleList = allPeople
      .filter((p) => sessionDivisionIdSet.has(p.divisionId))
      .sort((a, b) => {
        const orderDiff =
          (divisionSortMap.get(a.divisionId) ?? 0) - (divisionSortMap.get(b.divisionId) ?? 0)
        if (orderDiff !== 0) return orderDiff
        const nameDiff = (divisionNameMap.get(a.divisionId) ?? '').localeCompare(
          divisionNameMap.get(b.divisionId) ?? '',
        )
        if (nameDiff !== 0) return nameDiff
        return a.name.localeCompare(b.name)
      })
      .map((p) => ({
        id: p.id,
        divisionId: p.divisionId,
        divisionName: divisionNameMap.get(p.divisionId) ?? 'Unknown',
        name: p.name,
        roleTitle: p.roleTitle,
        avatarUrl: p.avatarUrl,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }))

    const hasResults = enabledVotesCount > 0
    const publicSession = toPublicSession(sessionRow)
    const liveRow = allSessionsRows.find((s) => s.isActive) ?? null

    return {
      session: {
        ...publicSession,
        isResultsOpen: publicSession.isResultsOpen && hasResults,
        nomineeGroupName: assignedGroup?.name ?? null,
        categoriesCount: sessionCategoryList.length,
        enabledCategoriesCount: categoryInputs.length,
        divisionsCount: sessionDivisionsList.length,
        nomineesCount: sessionPeopleList.length,
        votersCount: selectedVoters.length,
        submissionsCount: selectedVoters.filter((row) => row.hasSubmitted).length,
        votesCount: enabledVotesCount,
        hasResults,
        pendingTiebreaksCount: summary.pendingTiebreaksCount,
      },
      liveSession: liveRow ? { id: liveRow.id, name: liveRow.name } : null,
      allSessions: allSessionsRows.map((s) => ({
        id: s.id,
        name: s.name,
        subtitle: s.subtitle,
        categoriesCount: categoryCountBySession.get(s.id) ?? 0,
      })),
      nomineeGroup: assignedGroup
        ? {
            id: assignedGroup.id,
            name: assignedGroup.name,
            description: assignedGroup.description,
            sharedWithSessions: allSessionsRows
              .filter((s) => s.nomineeGroupId === assignedGroup.id && s.id !== sessionRow.id)
              .map((s) => ({ id: s.id, name: s.name, isActive: s.isActive })),
          }
        : null,
      availableNomineeGroups: allNomineeGroups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        divisionsCount: divisionsCountByGroup.get(g.id) ?? 0,
        peopleCount: peopleCountByGroup.get(g.id) ?? 0,
      })),
      sessionCategories: sessionCategoryList,
      libraryCategories: allCategories.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        emoji: c.emoji,
        sortOrder: c.sortOrder,
        usageCount: categoryUsage.get(c.id) ?? 0,
        inSelectedSession: selectedCategoryIds.has(c.id),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      divisions: sessionDivisionsList.map((d) => ({
        id: d.id,
        groupId: d.groupId ?? assignedGroup?.id ?? '',
        name: d.name,
        description: d.description,
        sortOrder: d.sortOrder,
        peopleCount: peopleCountByDivision.get(d.id) ?? 0,
        voterCount: voterCountByDivision.get(d.id) ?? 0,
        submittedVoterCount: submittedCountByDivision.get(d.id) ?? 0,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
      people: sessionPeopleList,
      totalVoters: selectedVoters.length,
      totalSubmissions: selectedVoters.filter((row) => row.hasSubmitted).length,
      voterDivisionBreakdown: sessionDivisionsList.map((d) => ({
        divisionId: d.id,
        divisionName: d.name,
        registeredVoters: voterCountByDivision.get(d.id) ?? 0,
        submittedVoters: submittedCountByDivision.get(d.id) ?? 0,
      })),
      results,
      summary,
    }
  })

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

const sessionNameSchema = z.string().trim().min(1, 'Session name is required.').max(160)
const sessionSubtitleSchema = z.string().trim().max(400)
const accessModeSchema = z.enum(RESULTS_ACCESS_MODES as [ResultsAccessMode, ...ResultsAccessMode[]])

const createSessionSchema = z.object({
  name: sessionNameSchema,
  subtitle: sessionSubtitleSchema.optional(),
  activate: z.boolean().optional(),
  copyFromSessionId: uuid().nullable().optional(),
  nomineeGroupId: uuid().nullable().optional(),
  includeAllCategories: z.boolean().optional(),
})

export const createSession = createServerFn({ method: 'POST' })
  .validator(createSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const sessionId = crypto.randomUUID()

    let nomineeGroupId: string | null = null
    let categoryRows: Array<{
      sessionId: string
      categoryId: string
      sortOrder: number
      isEnabled: boolean
    }> = []

    if (data.copyFromSessionId) {
      const [sourceSession, sourceCategories] = await Promise.all([
        requireSession(data.copyFromSessionId),
        db
          .select()
          .from(sessionCategories)
          .where(eq(sessionCategories.sessionId, data.copyFromSessionId)),
        data.nomineeGroupId ? requireNomineeGroup(data.nomineeGroupId) : Promise.resolve(null),
      ])
      nomineeGroupId =
        data.nomineeGroupId !== undefined ? data.nomineeGroupId : sourceSession.nomineeGroupId
      // Tie-breakers belong to the source session's votes, so they are not copied.
      categoryRows = sourceCategories.map((row) => ({
        sessionId,
        categoryId: row.categoryId,
        sortOrder: row.sortOrder,
        isEnabled: row.isEnabled,
      }))
    } else {
      const includeAllCategories = data.includeAllCategories ?? true
      const [, library] = await Promise.all([
        data.nomineeGroupId ? requireNomineeGroup(data.nomineeGroupId) : Promise.resolve(null),
        includeAllCategories
          ? buildAllCategoriesSetupRows(sessionId)
          : Promise.resolve({ categoryRows: [] }),
      ])
      nomineeGroupId = data.nomineeGroupId ?? null
      categoryRows = library.categoryRows
    }

    const activate = data.activate === true
    const queries: BatchItem<'pg'>[] = []
    if (activate) {
      queries.push(
        db
          .update(sessions)
          .set({ isActive: false, updatedAt: new Date() })
          .where(eq(sessions.isActive, true)),
      )
    }
    queries.push(
      db.insert(sessions).values({
        id: sessionId,
        name: data.name,
        subtitle: data.subtitle?.trim() || DEFAULT_SESSION_SUBTITLE,
        nomineeGroupId,
        isActive: activate,
      }),
    )
    if (categoryRows.length > 0) queries.push(db.insert(sessionCategories).values(categoryRows))

    await runBatch(queries)

    return {
      id: sessionId,
      name: data.name,
      isActive: activate,
      nomineeGroupId,
      categoriesCount: categoryRows.length,
    }
  })

const updateSessionSchema = z.object({
  id: uuid(),
  name: sessionNameSchema,
  subtitle: sessionSubtitleSchema,
  votingOpen: z.boolean(),
  resultsOpen: z.boolean(),
  resultsRevealAt: z.string().nullable().optional(),
  resultsAccessMode: accessModeSchema,
})

export const updateSession = createServerFn({ method: 'POST' })
  .validator(updateSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    if (data.resultsOpen) {
      const [existing, enabledVotes] = await Promise.all([
        getSessionById(data.id),
        countEnabledSessionNominations(data.id),
      ])
      if (!existing) throw new Error('Session not found.')
      if (!existing.resultsOpen && enabledVotes === 0) {
        throw new Error(
          'Results cannot be opened yet — even by admins — until at least one nomination is submitted.',
        )
      }
    }

    let revealAt: Date | null = null
    if (data.resultsRevealAt && data.resultsRevealAt.trim().length > 0) {
      const parsed = new Date(data.resultsRevealAt)
      if (!Number.isFinite(parsed.getTime())) throw new Error('Invalid results reveal date/time format.')
      revealAt = parsed
    }

    const [updated] = await db
      .update(sessions)
      .set({
        name: data.name,
        subtitle: data.subtitle,
        votingOpen: data.votingOpen,
        resultsOpen: data.resultsOpen,
        resultsRevealAt: revealAt,
        resultsAccessMode: data.resultsAccessMode,
        updatedAt: new Date(),
      })
      .where(eq(sessions.id, data.id))
      .returning()

    if (!updated) throw new Error('Session not found.')
    return toPublicSession(updated)
  })

const setSessionNomineeGroupSchema = z.object({
  sessionId: uuid(),
  nomineeGroupId: uuid().nullable(),
})

export const setSessionNomineeGroup = createServerFn({ method: 'POST' })
  .validator(setSessionNomineeGroupSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [session, , [voterRow]] = await Promise.all([
      requireSession(data.sessionId),
      data.nomineeGroupId ? requireNomineeGroup(data.nomineeGroupId) : Promise.resolve(null),
      db
        .select({ total: count() })
        .from(sessionVoters)
        .where(eq(sessionVoters.sessionId, data.sessionId)),
    ])

    if (session.nomineeGroupId !== data.nomineeGroupId) {
      const voterCount = voterRow?.total ?? 0
      if (!canChangeSessionNomineeGroup(voterCount)) {
        throw new Error(
          `Cannot change the nominee group because ${voterCount} voter${voterCount === 1 ? ' has' : 's have'} already registered in this session.`,
        )
      }

      await db
        .update(sessions)
        .set({ nomineeGroupId: data.nomineeGroupId, updatedAt: new Date() })
        .where(eq(sessions.id, data.sessionId))
    }

    return {
      sessionId: data.sessionId,
      nomineeGroupId: data.nomineeGroupId,
    }
  })

const duplicateGroupForSessionSchema = z.object({
  sessionId: uuid(),
  name: z.string().trim().min(1, 'Nominee group name is required.').max(140),
  description: z.string().trim().max(400).nullable().optional(),
})

export const duplicateGroupForSession = createServerFn({ method: 'POST' })
  .validator(duplicateGroupForSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [session, [voterRow]] = await Promise.all([
      requireSession(data.sessionId),
      db
        .select({ total: count() })
        .from(sessionVoters)
        .where(eq(sessionVoters.sessionId, data.sessionId)),
    ])

    if (!session.nomineeGroupId) {
      throw new Error('This session does not have a nominee group to duplicate.')
    }

    const voterCount = voterRow?.total ?? 0
    if (!canChangeSessionNomineeGroup(voterCount)) {
      throw new Error(
        `Cannot duplicate and switch nominee groups because ${voterCount} voter${voterCount === 1 ? ' has' : 's have'} already registered in this session.`,
      )
    }

    const [sourceGroup, sourceDivisions] = await Promise.all([
      requireNomineeGroup(session.nomineeGroupId),
      db
        .select()
        .from(divisions)
        .where(eq(divisions.groupId, session.nomineeGroupId))
        .orderBy(asc(divisions.sortOrder), asc(divisions.name)),
    ])

    const sourceDivisionIds = sourceDivisions.map((d) => d.id)
    const sourcePeople =
      sourceDivisionIds.length > 0
        ? await db
            .select()
            .from(people)
            .where(inArray(people.divisionId, sourceDivisionIds))
            .orderBy(asc(people.name))
        : []

    const newGroupId = crypto.randomUUID()
    const divisionIdMap = new Map<string, string>()
    const clonedDivisions = sourceDivisions.map((d) => {
      const newDivisionId = crypto.randomUUID()
      divisionIdMap.set(d.id, newDivisionId)
      return {
        id: newDivisionId,
        groupId: newGroupId,
        name: d.name,
        description: d.description,
        sortOrder: d.sortOrder,
      }
    })

    const clonedPeople = sourcePeople.flatMap((p) => {
      const newDivisionId = divisionIdMap.get(p.divisionId)
      if (!newDivisionId) return []
      return [
        {
          id: crypto.randomUUID(),
          divisionId: newDivisionId,
          name: p.name,
          roleTitle: p.roleTitle,
          avatarUrl: p.avatarUrl,
        },
      ]
    })

    const queries: BatchItem<'pg'>[] = [
      db.insert(nomineeGroups).values({
        id: newGroupId,
        name: data.name,
        description:
          data.description !== undefined ? data.description || null : sourceGroup.description,
      }),
    ]
    if (clonedDivisions.length > 0) {
      queries.push(db.insert(divisions).values(clonedDivisions))
    }
    if (clonedPeople.length > 0) {
      queries.push(db.insert(people).values(clonedPeople))
    }
    queries.push(
      db
        .update(sessions)
        .set({ nomineeGroupId: newGroupId, updatedAt: new Date() })
        .where(eq(sessions.id, data.sessionId)),
    )

    try {
      await runBatch(queries)
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`A nominee group named "${data.name}" already exists.`)
      }
      throw error
    }

    return {
      groupId: newGroupId,
      name: data.name,
      divisionsCount: clonedDivisions.length,
      peopleCount: clonedPeople.length,
    }
  })

const setActiveSessionSchema = z.object({ id: uuid().nullable() })

export const setActiveSession = createServerFn({ method: 'POST' })
  .validator(setActiveSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const now = new Date()

    const deactivateAll = db
      .update(sessions)
      .set({ isActive: false, updatedAt: now })
      .where(eq(sessions.isActive, true))

    if (data.id === null) {
      await deactivateAll
      return { activeSessionId: null as string | null }
    }

    const target = await requireSession(data.id)
    // One batch = one transaction, so voters never see two (or zero) live sessions mid-switch.
    await runBatch([
      deactivateAll,
      db.update(sessions).set({ isActive: true, updatedAt: now }).where(eq(sessions.id, target.id)),
    ])
    return { activeSessionId: target.id as string | null }
  })

const byIdSchema = z.object({ id: uuid() })

export const deleteSession = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    // Cascades session_categories, session_voters and session_nominations;
    // the nominee groups and reusable category library are untouched.
    const deleted = await db
      .delete(sessions)
      .where(eq(sessions.id, data.id))
      .returning({ id: sessions.id })
    if (deleted.length === 0) throw new Error('Session not found.')
    return { deletedId: data.id }
  })

// ---------------------------------------------------------------------------
// Session <-> categories assignment
// ---------------------------------------------------------------------------

const sessionCategorySchema = z.object({ sessionId: uuid(), categoryId: uuid() })

async function nextSessionCategorySortOrder(sessionId: string): Promise<number> {
  const db = getDb()
  const [row] = await db
    .select({ max: sql<number>`coalesce(max(${sessionCategories.sortOrder}), 0)`.mapWith(Number) })
    .from(sessionCategories)
    .where(eq(sessionCategories.sessionId, sessionId))
  return (row?.max ?? 0) + 1
}

export const addCategoryToSession = createServerFn({ method: 'POST' })
  .validator(sessionCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const [, sortOrder] = await Promise.all([
      requireSession(data.sessionId),
      nextSessionCategorySortOrder(data.sessionId),
    ])

    try {
      await db
        .insert(sessionCategories)
        .values({ sessionId: data.sessionId, categoryId: data.categoryId, sortOrder, isEnabled: true })
        .onConflictDoNothing({ target: [sessionCategories.sessionId, sessionCategories.categoryId] })
    } catch (error) {
      if (extractPgErrorCode(error) === '23503') throw new Error('Category not found in the library.')
      throw error
    }
    return { sessionId: data.sessionId, categoryId: data.categoryId }
  })

const addCategoriesToSessionSchema = z.object({
  sessionId: uuid(),
  categoryIds: z.array(uuid()).min(1),
})

export const addCategoriesToSession = createServerFn({ method: 'POST' })
  .validator(addCategoriesToSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const uniqueCategoryIds = Array.from(new Set(data.categoryIds))

    const [, startSortOrder] = await Promise.all([
      requireSession(data.sessionId),
      nextSessionCategorySortOrder(data.sessionId),
    ])

    const rows = uniqueCategoryIds.map((categoryId, index) => ({
      sessionId: data.sessionId,
      categoryId,
      sortOrder: startSortOrder + index,
      isEnabled: true,
    }))

    try {
      const inserted = await db
        .insert(sessionCategories)
        .values(rows)
        .onConflictDoNothing({ target: [sessionCategories.sessionId, sessionCategories.categoryId] })
        .returning({ categoryId: sessionCategories.categoryId })

      return { sessionId: data.sessionId, addedCount: inserted.length }
    } catch (error) {
      if (extractPgErrorCode(error) === '23503') {
        throw new Error('One or more selected categories were not found in the library.')
      }
      throw error
    }
  })

export const removeCategoryFromSession = createServerFn({ method: 'POST' })
  .validator(sessionCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    // Votes already cast stay in session_nominations and return if the category is re-added.
    const deleted = await db
      .delete(sessionCategories)
      .where(and(eq(sessionCategories.sessionId, data.sessionId), eq(sessionCategories.categoryId, data.categoryId)))
      .returning({ id: sessionCategories.id })
    if (deleted.length === 0) throw new Error('This category is not part of the session.')
    return { sessionId: data.sessionId, categoryId: data.categoryId }
  })

export const toggleSessionCategory = createServerFn({ method: 'POST' })
  .validator(sessionCategorySchema.extend({ isEnabled: z.boolean() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const [updated] = await db
      .update(sessionCategories)
      .set({ isEnabled: data.isEnabled, updatedAt: new Date() })
      .where(and(eq(sessionCategories.sessionId, data.sessionId), eq(sessionCategories.categoryId, data.categoryId)))
      .returning({ id: sessionCategories.id })
    if (!updated) throw new Error('This category is not part of the session.')
    return { sessionId: data.sessionId, categoryId: data.categoryId, isEnabled: data.isEnabled }
  })

const reorderSessionCategoriesSchema = z.object({
  sessionId: uuid(),
  orderedCategoryIds: z.array(uuid()).min(1),
})

export const reorderSessionCategories = createServerFn({ method: 'POST' })
  .validator(reorderSessionCategoriesSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const now = new Date()
    await runBatch(
      data.orderedCategoryIds.map((categoryId, index) =>
        db
          .update(sessionCategories)
          .set({ sortOrder: index + 1, updatedAt: now })
          .where(and(eq(sessionCategories.sessionId, data.sessionId), eq(sessionCategories.categoryId, categoryId))),
      ),
    )
    return { success: true }
  })

// ---------------------------------------------------------------------------
// Nominee Groups
// ---------------------------------------------------------------------------

const nomineeGroupFieldsSchema = z.object({
  name: z.string().trim().min(1, 'Nominee group name is required.').max(140),
  description: z.string().trim().max(400).nullable().optional(),
})

export const createNomineeGroup = createServerFn({ method: 'POST' })
  .validator(nomineeGroupFieldsSchema.extend({ copyFromGroupId: uuid().nullable().optional() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const newGroupId = crypto.randomUUID()

    let clonedDivisions: Array<{
      id: string
      groupId: string
      name: string
      description: string | null
      sortOrder: number
    }> = []
    let clonedPeople: Array<{
      id: string
      divisionId: string
      name: string
      roleTitle: string | null
      avatarUrl: string | null
    }> = []

    if (data.copyFromGroupId) {
      const [, sourceDivisions] = await Promise.all([
        requireNomineeGroup(data.copyFromGroupId),
        db
          .select()
          .from(divisions)
          .where(eq(divisions.groupId, data.copyFromGroupId))
          .orderBy(asc(divisions.sortOrder), asc(divisions.name)),
      ])

      const sourceDivisionIds = sourceDivisions.map((d) => d.id)
      const sourcePeople =
        sourceDivisionIds.length > 0
          ? await db
              .select()
              .from(people)
              .where(inArray(people.divisionId, sourceDivisionIds))
              .orderBy(asc(people.name))
          : []

      const divisionIdMap = new Map<string, string>()
      clonedDivisions = sourceDivisions.map((d) => {
        const newDivisionId = crypto.randomUUID()
        divisionIdMap.set(d.id, newDivisionId)
        return {
          id: newDivisionId,
          groupId: newGroupId,
          name: d.name,
          description: d.description,
          sortOrder: d.sortOrder,
        }
      })

      clonedPeople = sourcePeople.flatMap((p) => {
        const newDivisionId = divisionIdMap.get(p.divisionId)
        if (!newDivisionId) return []
        return [
          {
            id: crypto.randomUUID(),
            divisionId: newDivisionId,
            name: p.name,
            roleTitle: p.roleTitle,
            avatarUrl: p.avatarUrl,
          },
        ]
      })
    }

    const description = data.description || null
    const queries: BatchItem<'pg'>[] = [
      db.insert(nomineeGroups).values({ id: newGroupId, name: data.name, description }),
    ]
    if (clonedDivisions.length > 0) queries.push(db.insert(divisions).values(clonedDivisions))
    if (clonedPeople.length > 0) queries.push(db.insert(people).values(clonedPeople))

    try {
      await runBatch(queries)
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`A nominee group named "${data.name}" already exists.`)
      }
      throw error
    }

    return {
      id: newGroupId,
      name: data.name,
      description,
      divisionsCount: clonedDivisions.length,
      peopleCount: clonedPeople.length,
    }
  })

export const updateNomineeGroup = createServerFn({ method: 'POST' })
  .validator(nomineeGroupFieldsSchema.extend({ id: uuid() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    try {
      const [updated] = await db
        .update(nomineeGroups)
        .set({
          name: data.name,
          description: data.description ?? null,
          updatedAt: new Date(),
        })
        .where(eq(nomineeGroups.id, data.id))
        .returning()

      if (!updated) throw new Error('Nominee group not found.')
      return {
        id: updated.id,
        name: updated.name,
        description: updated.description,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`A nominee group named "${data.name}" already exists.`)
      }
      throw error
    }
  })

export const deleteNomineeGroup = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const referencingSessions = await db
      .select({ id: sessions.id, name: sessions.name })
      .from(sessions)
      .where(eq(sessions.nomineeGroupId, data.id))

    if (!canDeleteNomineeGroup(referencingSessions.length)) {
      const names = referencingSessions.map((s) => `"${s.name}"`).join(', ')
      throw new Error(
        `Cannot delete this nominee group because it is currently used by: ${names}.`,
      )
    }

    try {
      const deleted = await db
        .delete(nomineeGroups)
        .where(eq(nomineeGroups.id, data.id))
        .returning({ id: nomineeGroups.id })
      if (deleted.length === 0) throw new Error('Nominee group not found.')
      return { deletedId: data.id }
    } catch (error) {
      if (extractPgErrorCode(error) === '23503') {
        throw new Error(
          'Cannot delete this nominee group because voters or submitted nominations in some session still reference its divisions.',
        )
      }
      throw error
    }
  })

// ---------------------------------------------------------------------------
// Divisions (scoped to a Nominee Group)
// ---------------------------------------------------------------------------

const createDivisionSchema = z.object({
  groupId: uuid(),
  name: z.string().trim().min(1, 'Division name is required.').max(120),
  description: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().optional(),
})

export const createDivision = createServerFn({ method: 'POST' })
  .validator(createDivisionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [, maxSortOrderRow] = await Promise.all([
      requireNomineeGroup(data.groupId),
      data.sortOrder === undefined
        ? db
            .select({ max: sql<number>`coalesce(max(${divisions.sortOrder}), 0)`.mapWith(Number) })
            .from(divisions)
            .where(eq(divisions.groupId, data.groupId))
            .then((rows) => rows[0])
        : Promise.resolve(null),
    ])
    const sortOrder = data.sortOrder ?? (maxSortOrderRow?.max ?? 0) + 1
    const id = crypto.randomUUID()

    try {
      await db.insert(divisions).values({
        id,
        groupId: data.groupId,
        name: data.name,
        description: data.description || null,
        sortOrder,
      })
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`"${data.name}" already exists in this group.`)
      }
      throw error
    }

    return {
      id,
      groupId: data.groupId,
      name: data.name,
      description: data.description || null,
      sortOrder,
    }
  })

const updateDivisionSchema = z.object({
  id: uuid(),
  name: z.string().trim().min(1, 'Division name is required.').max(120),
  description: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().optional(),
})

export const updateDivision = createServerFn({ method: 'POST' })
  .validator(updateDivisionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    try {
      const [updated] = await db
        .update(divisions)
        .set({
          name: data.name,
          description: data.description ?? null,
          ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
          updatedAt: new Date(),
        })
        .where(eq(divisions.id, data.id))
        .returning()

      if (!updated) throw new Error('Division not found.')
      return {
        id: updated.id,
        groupId: updated.groupId,
        name: updated.name,
        description: updated.description,
        sortOrder: updated.sortOrder,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`"${data.name}" already exists in this group.`)
      }
      throw error
    }
  })

export const deleteDivision = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    try {
      const deleted = await db
        .delete(divisions)
        .where(eq(divisions.id, data.id))
        .returning({ id: divisions.id })
      if (deleted.length === 0) throw new Error('Division not found.')
      return { deletedId: data.id }
    } catch (error) {
      if (extractPgErrorCode(error) === '23503') {
        throw new Error(
          'Cannot delete this division because voters or submitted nominations in some session are still linked to it.',
        )
      }
      throw error
    }
  })

const reorderDivisionsSchema = z.object({
  groupId: uuid(),
  orderedIds: z.array(uuid()).min(1),
})

export const reorderDivisions = createServerFn({ method: 'POST' })
  .validator(reorderDivisionsSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const now = new Date()
    await runBatch(
      data.orderedIds.map((id, index) =>
        db
          .update(divisions)
          .set({ sortOrder: index + 1, updatedAt: now })
          .where(and(eq(divisions.id, id), eq(divisions.groupId, data.groupId))),
      ),
    )
    return { success: true }
  })

const duplicateDivisionToGroupSchema = z.object({
  sourceDivisionId: uuid(),
  targetGroupId: uuid(),
  newName: z.string().trim().max(120).nullable().optional(),
  mergeIfExists: z.boolean().optional(),
})

export const duplicateDivisionToGroup = createServerFn({ method: 'POST' })
  .validator(duplicateDivisionToGroupSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [[sourceDivision], sourcePeople, [targetGroup], targetDivisions] = await Promise.all([
      db.select().from(divisions).where(eq(divisions.id, data.sourceDivisionId)).limit(1),
      db
        .select()
        .from(people)
        .where(eq(people.divisionId, data.sourceDivisionId))
        .orderBy(asc(people.name)),
      db.select().from(nomineeGroups).where(eq(nomineeGroups.id, data.targetGroupId)).limit(1),
      db.select().from(divisions).where(eq(divisions.groupId, data.targetGroupId)),
    ])

    if (!sourceDivision) throw new Error('Source division not found.')
    if (!targetGroup) throw new Error('Target nominee group not found.')

    const divisionName = data.newName?.trim() || sourceDivision.name
    const existingTarget = targetDivisions.find(
      (d) => d.name.trim().toLowerCase() === divisionName.toLowerCase(),
    )

    if (existingTarget) {
      if (data.mergeIfExists !== true) {
        throw new Error(
          `A division named "${existingTarget.name}" already exists in "${targetGroup.name}". Rename it or enable merge to copy missing people into it.`,
        )
      }

      const existingPeople = await db
        .select({ name: people.name })
        .from(people)
        .where(eq(people.divisionId, existingTarget.id))

      const { toInsert, skippedCount } = planDivisionPeopleMerge(
        sourcePeople,
        existingPeople.map((p) => p.name),
      )

      if (toInsert.length === 0) {
        return {
          targetDivisionId: existingTarget.id,
          targetGroupId: targetGroup.id,
          divisionName: existingTarget.name,
          createdDivision: false,
          copiedPeopleCount: 0,
          skippedPeopleCount: skippedCount,
        }
      }

      const inserted = await db
        .insert(people)
        .values(
          toInsert.map((p) => ({
            divisionId: existingTarget.id,
            name: p.name,
            roleTitle: p.roleTitle,
            avatarUrl: p.avatarUrl,
          })),
        )
        .onConflictDoNothing({ target: [people.divisionId, people.name] })
        .returning({ id: people.id })

      return {
        targetDivisionId: existingTarget.id,
        targetGroupId: targetGroup.id,
        divisionName: existingTarget.name,
        createdDivision: false,
        copiedPeopleCount: inserted.length,
        skippedPeopleCount: skippedCount + (toInsert.length - inserted.length),
      }
    }

    const nextSortOrder =
      targetDivisions.reduce((max, d) => Math.max(max, d.sortOrder), 0) + 1
    const newDivisionId = crypto.randomUUID()

    const queries: BatchItem<'pg'>[] = [
      db.insert(divisions).values({
        id: newDivisionId,
        groupId: targetGroup.id,
        name: divisionName,
        description: sourceDivision.description,
        sortOrder: nextSortOrder,
      }),
    ]

    if (sourcePeople.length > 0) {
      queries.push(
        db.insert(people).values(
          sourcePeople.map((p) => ({
            id: crypto.randomUUID(),
            divisionId: newDivisionId,
            name: p.name,
            roleTitle: p.roleTitle,
            avatarUrl: p.avatarUrl,
          })),
        ),
      )
    }

    try {
      await runBatch(queries)
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(
          `"${divisionName}" already exists in "${targetGroup.name}". Rename it or enable merge to copy missing people into it.`,
        )
      }
      throw error
    }

    return {
      targetDivisionId: newDivisionId,
      targetGroupId: targetGroup.id,
      divisionName,
      createdDivision: true,
      copiedPeopleCount: sourcePeople.length,
      skippedPeopleCount: 0,
    }
  })

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

const createPersonSchema = z.object({
  divisionId: uuid(),
  name: z.string().trim().min(1, 'Name is required.').max(140),
  roleTitle: z.string().trim().max(140).nullable().optional(),
  avatarUrl: z.string().trim().url().nullable().optional().or(z.literal('')),
})

export const createPerson = createServerFn({ method: 'POST' })
  .validator(createPersonSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    try {
      const [created] = await db
        .insert(people)
        .values({
          divisionId: data.divisionId,
          name: data.name,
          roleTitle: data.roleTitle || null,
          avatarUrl: data.avatarUrl || null,
        })
        .returning()

      return {
        id: created.id,
        divisionId: created.divisionId,
        name: created.name,
        roleTitle: created.roleTitle,
        avatarUrl: created.avatarUrl,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`"${data.name}" already exists in this division.`)
      }
      if (extractPgErrorCode(error) === '23503') throw new Error('Selected division does not exist.')
      throw error
    }
  })

const bulkCreatePeopleSchema = z.object({ divisionId: uuid(), names: z.array(z.string()) })

export const bulkCreatePeople = createServerFn({ method: 'POST' })
  .validator(bulkCreatePeopleSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [[division], existingPeople] = await Promise.all([
      db
        .select({ id: divisions.id })
        .from(divisions)
        .where(eq(divisions.id, data.divisionId))
        .limit(1),
      db
        .select({ name: people.name })
        .from(people)
        .where(eq(people.divisionId, data.divisionId)),
    ])
    if (!division) throw new Error('Selected division does not exist.')
    const existingNormalized = new Set(existingPeople.map((p) => p.name.trim().toLowerCase()))

    const seenInBatch = new Set<string>()
    const toInsert: Array<{ divisionId: string; name: string }> = []
    let skippedCount = 0

    for (const rawName of data.names) {
      const cleaned = rawName.trim()
      if (!cleaned) continue
      const key = cleaned.toLowerCase()
      if (existingNormalized.has(key) || seenInBatch.has(key)) {
        skippedCount += 1
        continue
      }
      seenInBatch.add(key)
      toInsert.push({ divisionId: data.divisionId, name: cleaned })
    }

    if (toInsert.length === 0) {
      return {
        createdCount: 0,
        skippedCount,
        created: [] as Array<{ id: string; name: string; divisionId: string }>,
      }
    }

    const inserted = await db
      .insert(people)
      .values(toInsert)
      .onConflictDoNothing({ target: [people.divisionId, people.name] })
      .returning({ id: people.id, name: people.name, divisionId: people.divisionId })

    return {
      createdCount: inserted.length,
      skippedCount: skippedCount + (toInsert.length - inserted.length),
      created: inserted,
    }
  })

const updatePersonSchema = z.object({
  id: uuid(),
  divisionId: uuid(),
  name: z.string().trim().min(1, 'Name is required.').max(140),
  roleTitle: z.string().trim().max(140).nullable().optional(),
  avatarUrl: z.string().trim().url().nullable().optional().or(z.literal('')),
})

export const updatePerson = createServerFn({ method: 'POST' })
  .validator(updatePersonSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [[currentPerson], [targetDivision]] = await Promise.all([
      db
        .select({ id: people.id, groupId: divisions.groupId })
        .from(people)
        .innerJoin(divisions, eq(people.divisionId, divisions.id))
        .where(eq(people.id, data.id))
        .limit(1),
      db
        .select({ id: divisions.id, groupId: divisions.groupId })
        .from(divisions)
        .where(eq(divisions.id, data.divisionId))
        .limit(1),
    ])

    if (!currentPerson) throw new Error('Person not found.')
    if (!targetDivision) throw new Error('Selected division does not exist.')
    if (currentPerson.groupId !== targetDivision.groupId) {
      throw new Error(
        'Cannot move a person to a division in a different nominee group. Use Duplicate to copy them into another group instead.',
      )
    }

    try {
      const [updated] = await db
        .update(people)
        .set({
          divisionId: data.divisionId,
          name: data.name,
          roleTitle: data.roleTitle ?? null,
          avatarUrl: data.avatarUrl || null,
          updatedAt: new Date(),
        })
        .where(eq(people.id, data.id))
        .returning()

      if (!updated) throw new Error('Person not found.')
      return {
        id: updated.id,
        divisionId: updated.divisionId,
        name: updated.name,
        roleTitle: updated.roleTitle,
        avatarUrl: updated.avatarUrl,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`"${data.name}" already exists in the selected division.`)
      }
      if (extractPgErrorCode(error) === '23503') throw new Error('Selected division does not exist.')
      throw error
    }
  })

const duplicatePersonToDivisionSchema = z.object({
  sourcePersonId: uuid(),
  targetDivisionId: uuid(),
})

export const duplicatePersonToDivision = createServerFn({ method: 'POST' })
  .validator(duplicatePersonToDivisionSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [[sourcePerson], [targetDivision]] = await Promise.all([
      db.select().from(people).where(eq(people.id, data.sourcePersonId)).limit(1),
      db
        .select({ id: divisions.id })
        .from(divisions)
        .where(eq(divisions.id, data.targetDivisionId))
        .limit(1),
    ])

    if (!sourcePerson) throw new Error('Person not found.')
    if (!targetDivision) throw new Error('Target division does not exist.')

    try {
      const [created] = await db
        .insert(people)
        .values({
          divisionId: targetDivision.id,
          name: sourcePerson.name,
          roleTitle: sourcePerson.roleTitle,
          avatarUrl: sourcePerson.avatarUrl,
        })
        .returning()

      return {
        id: created.id,
        divisionId: created.divisionId,
        name: created.name,
        roleTitle: created.roleTitle,
        avatarUrl: created.avatarUrl,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`"${sourcePerson.name}" already exists in the target division.`)
      }
      throw error
    }
  })

export const deletePerson = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    const deleted = await db
      .delete(people)
      .where(eq(people.id, data.id))
      .returning({ id: people.id })
    if (deleted.length === 0) throw new Error('Person not found.')
    return { deletedId: data.id }
  })

// ---------------------------------------------------------------------------
// Library: categories
// ---------------------------------------------------------------------------

const categoryFieldsSchema = z.object({
  title: z.string().trim().min(1, 'Category title is required.').max(140),
  description: z.string().trim().max(400).nullable().optional(),
  emoji: z.string().trim().max(16).nullable().optional(),
})

export const createCategory = createServerFn({ method: 'POST' })
  .validator(categoryFieldsSchema.extend({ attachToSessionId: uuid().nullable().optional() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [[maxSortOrderRow], , sessionSortOrder] = await Promise.all([
      db
        .select({ max: sql<number>`coalesce(max(${categories.sortOrder}), 0)`.mapWith(Number) })
        .from(categories),
      data.attachToSessionId ? requireSession(data.attachToSessionId) : Promise.resolve(null),
      data.attachToSessionId ? nextSessionCategorySortOrder(data.attachToSessionId) : Promise.resolve(null),
    ])
    const sortOrder = (maxSortOrderRow?.max ?? 0) + 1

    const id = crypto.randomUUID()
    const queries: BatchItem<'pg'>[] = [
      db.insert(categories).values({
        id,
        title: data.title,
        description: data.description || null,
        emoji: data.emoji || null,
        sortOrder,
      }),
    ]
    if (data.attachToSessionId && sessionSortOrder !== null) {
      queries.push(
        db.insert(sessionCategories).values({
          sessionId: data.attachToSessionId,
          categoryId: id,
          sortOrder: sessionSortOrder,
          isEnabled: true,
        }),
      )
    }
    await runBatch(queries)

    return {
      id,
      title: data.title,
      description: data.description || null,
      emoji: data.emoji || null,
      sortOrder,
      attachedToSessionId: data.attachToSessionId ?? null,
    }
  })

export const updateCategory = createServerFn({ method: 'POST' })
  .validator(categoryFieldsSchema.extend({ id: uuid() }))
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [updated] = await db
      .update(categories)
      .set({
        title: data.title,
        description: data.description ?? null,
        emoji: data.emoji ?? null,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, data.id))
      .returning()

    if (!updated) throw new Error('Category not found.')
    return {
      id: updated.id,
      title: updated.title,
      description: updated.description,
      emoji: updated.emoji,
      sortOrder: updated.sortOrder,
    }
  })

export const deleteCategory = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()
    // Cascades to every session's ballot entry and the votes cast in it.
    const deleted = await db
      .delete(categories)
      .where(eq(categories.id, data.id))
      .returning({ id: categories.id })
    if (deleted.length === 0) throw new Error('Category not found.')
    return { deletedId: data.id }
  })

// ---------------------------------------------------------------------------
// Per-session tie-breakers
// ---------------------------------------------------------------------------

const setAdminTiebreakWinnerSchema = z.object({
  sessionId: uuid(),
  categoryId: uuid(),
  personId: uuid(),
  note: z.string().trim().max(500).nullable().optional(),
})

export const setAdminTiebreakWinner = createServerFn({ method: 'POST' })
  .validator(setAdminTiebreakWinnerSchema)
  .handler(async ({ data }) => {
    const admin = await requireAdmin()
    const db = getDb()

    const { categoryInputs, voteInputs } = await loadGradingInputs(data.sessionId, {
      categoryIds: [data.categoryId],
    })
    const targetCategory = categoryInputs[0]
    if (!targetCategory) throw new Error('This category is not part of the session.')

    // Recompute standings ignoring any previous pick to confirm the tier-3 tie.
    const currentResult = gradeCategory(
      { ...targetCategory, adminTiebreakWinnerPersonId: null },
      voteInputs,
    )
    const isEligibleFinalist =
      currentResult.tiedFinalists.length > 1 &&
      currentResult.tiedFinalists.some((finalist) => finalist.personId === data.personId)
    if (!isEligibleFinalist) {
      throw new Error(
        'Selected nominee is not currently among the tied finalists for this category.',
      )
    }

    const now = new Date()
    const decidedBy = admin.displayName ?? admin.email ?? admin.userId

    const [updated] = await db
      .update(sessionCategories)
      .set({
        adminTiebreakWinnerPersonId: data.personId,
        adminTiebreakNote: data.note || null,
        adminTiebreakDecidedBy: decidedBy,
        adminTiebreakDecidedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(sessionCategories.sessionId, data.sessionId),
          eq(sessionCategories.categoryId, data.categoryId),
        ),
      )
      .returning()

    if (!updated) throw new Error('This category is not part of the session.')
    return {
      sessionId: updated.sessionId,
      categoryId: updated.categoryId,
      adminTiebreakWinnerPersonId: updated.adminTiebreakWinnerPersonId,
      adminTiebreakNote: updated.adminTiebreakNote,
      adminTiebreakDecidedBy: updated.adminTiebreakDecidedBy,
      adminTiebreakDecidedAt: updated.adminTiebreakDecidedAt
        ? updated.adminTiebreakDecidedAt.toISOString()
        : null,
    }
  })

export const clearAdminTiebreakWinner = createServerFn({ method: 'POST' })
  .validator(sessionCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin({ includeProfile: false })
    const db = getDb()

    const [updated] = await db
      .update(sessionCategories)
      .set({
        adminTiebreakWinnerPersonId: null,
        adminTiebreakNote: null,
        adminTiebreakDecidedBy: null,
        adminTiebreakDecidedAt: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(sessionCategories.sessionId, data.sessionId),
          eq(sessionCategories.categoryId, data.categoryId),
        ),
      )
      .returning({ categoryId: sessionCategories.categoryId })

    if (!updated) throw new Error('This category is not part of the session.')
    return { sessionId: data.sessionId, categoryId: updated.categoryId }
  })
