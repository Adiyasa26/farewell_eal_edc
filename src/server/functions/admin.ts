import { createServerFn } from '@tanstack/react-start'
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { z } from 'zod'
import { getDb } from '@/db'
import {
  DEFAULT_SESSION_SUBTITLE,
  categories,
  divisions,
  people,
  sessionCategories,
  sessionDivisions,
  sessionVoters,
  sessions,
} from '@/db/schema'
import { gradeAllCategories, gradeCategory } from '@/lib/grading'
import { RESULTS_ACCESS_MODES, pickSelectedSession, type ResultsAccessMode } from '@/lib/session-access'
import { requireAdmin } from '@/server/auth'
import {
  buildFullLibrarySetupRows,
  ensureDefaultSessionIfEmpty,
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

function countBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, number> {
  const map = new Map<string, number>()
  for (const row of rows) map.set(key(row), (map.get(key(row)) ?? 0) + 1)
  return map
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

const dashboardSchema = z.object({ sessionId: uuid().optional() }).optional()

export const getAdminDashboardData = createServerFn({ method: 'GET' })
  .validator(dashboardSchema)
  .handler(async ({ data }) => {
    const admin = await requireAdmin()
    const db = getDb()

    await ensureDefaultSessionIfEmpty()

    const [sessionRows, divisionRows, peopleRows, categoryRows, sessionCategoryRows, sessionDivisionRows, voterStats] =
      await Promise.all([
        db.select().from(sessions).orderBy(desc(sessions.isActive), desc(sessions.createdAt)),
        db.select().from(divisions).orderBy(asc(divisions.sortOrder), asc(divisions.name)),
        db.select().from(people).orderBy(asc(people.name)),
        db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.createdAt)),
        db.select().from(sessionCategories),
        db.select().from(sessionDivisions),
        db
          .select({
            sessionId: sessionVoters.sessionId,
            voters: count(),
            submitted: sql<number>`count(*) filter (where ${sessionVoters.hasSubmitted})`.mapWith(Number),
          })
          .from(sessionVoters)
          .groupBy(sessionVoters.sessionId),
      ])

    const voterStatsBySession = new Map(voterStats.map((row) => [row.sessionId, row]))
    const enabledCategoryCountBySession = countBy(
      sessionCategoryRows.filter((row) => row.isEnabled),
      (row) => row.sessionId,
    )
    const categoryCountBySession = countBy(sessionCategoryRows, (row) => row.sessionId)
    const divisionCountBySession = countBy(sessionDivisionRows, (row) => row.sessionId)
    const categoryUsage = countBy(sessionCategoryRows, (row) => row.categoryId)
    const divisionUsage = countBy(sessionDivisionRows, (row) => row.divisionId)

    const sessionList = sessionRows.map((row) => {
      const stats = voterStatsBySession.get(row.id)
      return {
        ...toPublicSession(row),
        categoriesCount: categoryCountBySession.get(row.id) ?? 0,
        enabledCategoriesCount: enabledCategoryCountBySession.get(row.id) ?? 0,
        divisionsCount: divisionCountBySession.get(row.id) ?? 0,
        votersCount: stats?.voters ?? 0,
        submissionsCount: stats?.submitted ?? 0,
      }
    })

    const selectedSession = pickSelectedSession(sessionList, data?.sessionId ?? null)
    const selectedId = selectedSession?.id ?? null

    const [selectedVoters, gradingData] = selectedId
      ? await Promise.all([
          db
            .select({ divisionId: sessionVoters.divisionId, hasSubmitted: sessionVoters.hasSubmitted })
            .from(sessionVoters)
            .where(eq(sessionVoters.sessionId, selectedId)),
          loadGradingInputs(selectedId, { onlyEnabledCategories: true }),
        ])
      : [[], { categoryInputs: [], voteInputs: [] }]

    const { results, summary } = gradeAllCategories(gradingData.categoryInputs, gradingData.voteInputs)

    const voterCountByDivision = countBy(selectedVoters, (row) => row.divisionId)
    const submittedCountByDivision = countBy(
      selectedVoters.filter((row) => row.hasSubmitted),
      (row) => row.divisionId,
    )
    const peopleCountByDivision = countBy(peopleRows, (row) => row.divisionId)

    const categoryById = new Map(categoryRows.map((row) => [row.id, row]))
    const sessionCategoryList = sessionCategoryRows
      .filter((row) => row.sessionId === selectedId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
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
            adminTiebreakDecidedAt: row.adminTiebreakDecidedAt ? row.adminTiebreakDecidedAt.toISOString() : null,
          },
        ]
      })
    const selectedCategoryIds = new Set(sessionCategoryList.map((row) => row.categoryId))

    const sessionDivisionIds = sessionDivisionRows
      .filter((row) => row.sessionId === selectedId)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((row) => row.divisionId)
    const selectedDivisionIds = new Set(sessionDivisionIds)

    const divisionNameMap = new Map(divisionRows.map((d) => [d.id, d.name]))
    const divisionSortMap = new Map(divisionRows.map((d) => [d.id, d.sortOrder]))

    const enrichedPeople = [...peopleRows]
      .sort((a, b) => {
        const orderDiff = (divisionSortMap.get(a.divisionId) ?? 0) - (divisionSortMap.get(b.divisionId) ?? 0)
        if (orderDiff !== 0) return orderDiff
        const nameDiff = (divisionNameMap.get(a.divisionId) ?? '').localeCompare(divisionNameMap.get(b.divisionId) ?? '')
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

    const sessionDivisionList = divisionRows.filter((d) => selectedDivisionIds.has(d.id))

    return {
      adminOrg: { id: admin.adminOrgId, name: admin.adminOrgName, slug: admin.adminOrgSlug },
      sessions: sessionList,
      activeSessionId: sessionList.find((session) => session.isActive)?.id ?? null,
      selectedSession,
      sessionCategories: sessionCategoryList,
      sessionDivisionIds,
      libraryCategories: categoryRows.map((c) => ({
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
      divisions: divisionRows.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        sortOrder: d.sortOrder,
        peopleCount: peopleCountByDivision.get(d.id) ?? 0,
        usageCount: divisionUsage.get(d.id) ?? 0,
        inSelectedSession: selectedDivisionIds.has(d.id),
        voterCount: voterCountByDivision.get(d.id) ?? 0,
        submittedVoterCount: submittedCountByDivision.get(d.id) ?? 0,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
      people: enrichedPeople,
      totalVoters: selectedVoters.length,
      totalSubmissions: selectedVoters.filter((row) => row.hasSubmitted).length,
      voterDivisionBreakdown: sessionDivisionList.map((d) => ({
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
  includeAllDivisions: z.boolean().optional(),
  includeAllCategories: z.boolean().optional(),
})

export const createSession = createServerFn({ method: 'POST' })
  .validator(createSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()
    const sessionId = crypto.randomUUID()

    let divisionRows: Array<{ sessionId: string; divisionId: string; sortOrder: number }> = []
    let categoryRows: Array<{ sessionId: string; categoryId: string; sortOrder: number; isEnabled: boolean }> = []

    if (data.copyFromSessionId) {
      await requireSession(data.copyFromSessionId)
      const [sourceDivisions, sourceCategories] = await Promise.all([
        db.select().from(sessionDivisions).where(eq(sessionDivisions.sessionId, data.copyFromSessionId)),
        db.select().from(sessionCategories).where(eq(sessionCategories.sessionId, data.copyFromSessionId)),
      ])
      divisionRows = sourceDivisions.map((row) => ({ sessionId, divisionId: row.divisionId, sortOrder: row.sortOrder }))
      // Tie-breakers belong to the source session's votes, so they are not copied.
      categoryRows = sourceCategories.map((row) => ({
        sessionId,
        categoryId: row.categoryId,
        sortOrder: row.sortOrder,
        isEnabled: row.isEnabled,
      }))
    } else {
      const library = await buildFullLibrarySetupRows(sessionId)
      if (data.includeAllDivisions ?? true) divisionRows = library.divisionRows
      if (data.includeAllCategories ?? true) categoryRows = library.categoryRows
    }

    const activate = data.activate === true
    const queries: BatchItem<'pg'>[] = []
    if (activate) {
      queries.push(db.update(sessions).set({ isActive: false, updatedAt: new Date() }).where(eq(sessions.isActive, true)))
    }
    queries.push(
      db.insert(sessions).values({
        id: sessionId,
        name: data.name,
        subtitle: data.subtitle?.trim() || DEFAULT_SESSION_SUBTITLE,
        isActive: activate,
      }),
    )
    if (divisionRows.length > 0) queries.push(db.insert(sessionDivisions).values(divisionRows))
    if (categoryRows.length > 0) queries.push(db.insert(sessionCategories).values(categoryRows))

    await runBatch(queries)

    return {
      id: sessionId,
      name: data.name,
      isActive: activate,
      divisionsCount: divisionRows.length,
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
    await requireAdmin()
    const db = getDb()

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

const setActiveSessionSchema = z.object({ id: uuid().nullable() })

export const setActiveSession = createServerFn({ method: 'POST' })
  .validator(setActiveSessionSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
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
    await requireAdmin()
    const db = getDb()
    // Cascades session_categories, session_divisions, session_voters and
    // session_nominations; the reusable library is untouched.
    const deleted = await db.delete(sessions).where(eq(sessions.id, data.id)).returning({ id: sessions.id })
    if (deleted.length === 0) throw new Error('Session not found.')
    return { deletedId: data.id }
  })

// ---------------------------------------------------------------------------
// Session <-> library assignment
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
    await requireAdmin()
    const db = getDb()
    await requireSession(data.sessionId)
    const sortOrder = await nextSessionCategorySortOrder(data.sessionId)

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

export const removeCategoryFromSession = createServerFn({ method: 'POST' })
  .validator(sessionCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin()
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
    await requireAdmin()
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
    await requireAdmin()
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

async function applySessionDivisions(sessionId: string, divisionIds: string[]) {
  const db = getDb()
  await requireSession(sessionId)

  const wanted = new Set(divisionIds)
  const current = await db.select().from(sessionDivisions).where(eq(sessionDivisions.sessionId, sessionId))
  const currentIds = new Set(current.map((row) => row.divisionId))
  const toRemove = current.filter((row) => !wanted.has(row.divisionId)).map((row) => row.divisionId)
  const toAdd = [...wanted].filter((id) => !currentIds.has(id))

  if (toRemove.length > 0) {
    // Voters already registered to a division keep it for this session's ballot.
    const blocked = await db
      .select({ divisionId: sessionVoters.divisionId, name: divisions.name, total: count() })
      .from(sessionVoters)
      .innerJoin(divisions, eq(sessionVoters.divisionId, divisions.id))
      .where(and(eq(sessionVoters.sessionId, sessionId), inArray(sessionVoters.divisionId, toRemove)))
      .groupBy(sessionVoters.divisionId, divisions.name)
    if (blocked.length > 0) {
      const names = blocked.map((row) => `${row.name} (${row.total})`).join(', ')
      throw new Error(`Voters in this session are already registered to: ${names}. Those divisions must stay included.`)
    }
  }

  const addRows =
    toAdd.length > 0
      ? await db
          .select({ id: divisions.id, sortOrder: divisions.sortOrder })
          .from(divisions)
          .where(inArray(divisions.id, toAdd))
      : []

  const queries: BatchItem<'pg'>[] = []
  if (toRemove.length > 0) {
    queries.push(
      db
        .delete(sessionDivisions)
        .where(and(eq(sessionDivisions.sessionId, sessionId), inArray(sessionDivisions.divisionId, toRemove))),
    )
  }
  if (addRows.length > 0) {
    queries.push(
      db
        .insert(sessionDivisions)
        .values(addRows.map((row) => ({ sessionId, divisionId: row.id, sortOrder: row.sortOrder })))
        .onConflictDoNothing({ target: [sessionDivisions.sessionId, sessionDivisions.divisionId] }),
    )
  }
  await runBatch(queries)

  return { added: addRows.length, removed: toRemove.length }
}

export const setSessionDivisions = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: uuid(), divisionIds: z.array(uuid()) }))
  .handler(async ({ data }) => {
    await requireAdmin()
    return applySessionDivisions(data.sessionId, data.divisionIds)
  })

export const toggleDivisionInSession = createServerFn({ method: 'POST' })
  .validator(z.object({ sessionId: uuid(), divisionId: uuid(), included: z.boolean() }))
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()
    const current = await db
      .select({ divisionId: sessionDivisions.divisionId })
      .from(sessionDivisions)
      .where(eq(sessionDivisions.sessionId, data.sessionId))
    const ids = new Set(current.map((row) => row.divisionId))
    if (data.included) ids.add(data.divisionId)
    else ids.delete(data.divisionId)
    return applySessionDivisions(data.sessionId, [...ids])
  })

// ---------------------------------------------------------------------------
// Library: divisions
// ---------------------------------------------------------------------------

const createDivisionSchema = z.object({
  name: z.string().trim().min(1, 'Division name is required.').max(120),
  description: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().optional(),
  attachToSessionId: uuid().nullable().optional(),
})

export const createDivision = createServerFn({ method: 'POST' })
  .validator(createDivisionSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    let sortOrder = data.sortOrder
    if (sortOrder === undefined) {
      const existing = await db.select({ sortOrder: divisions.sortOrder }).from(divisions)
      sortOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1
    }
    if (data.attachToSessionId) await requireSession(data.attachToSessionId)

    const id = crypto.randomUUID()
    const queries: BatchItem<'pg'>[] = [
      db.insert(divisions).values({ id, name: data.name, description: data.description || null, sortOrder }),
    ]
    if (data.attachToSessionId) {
      queries.push(db.insert(sessionDivisions).values({ sessionId: data.attachToSessionId, divisionId: id, sortOrder }))
    }

    try {
      await runBatch(queries)
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') throw new Error(`A division named "${data.name}" already exists.`)
      throw error
    }

    return { id, name: data.name, description: data.description || null, sortOrder }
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
    await requireAdmin()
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
      return { id: updated.id, name: updated.name, description: updated.description, sortOrder: updated.sortOrder }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') throw new Error(`A division named "${data.name}" already exists.`)
      throw error
    }
  })

export const deleteDivision = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    try {
      const deleted = await db.delete(divisions).where(eq(divisions.id, data.id)).returning({ id: divisions.id })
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

const reorderSchema = z.object({ orderedIds: z.array(uuid()).min(1) })

export const reorderDivisions = createServerFn({ method: 'POST' })
  .validator(reorderSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()
    const now = new Date()
    // Keep every session's division order in step with the library order.
    await runBatch(
      data.orderedIds.flatMap((id, index) => [
        db.update(divisions).set({ sortOrder: index + 1, updatedAt: now }).where(eq(divisions.id, id)),
        db.update(sessionDivisions).set({ sortOrder: index + 1 }).where(eq(sessionDivisions.divisionId, id)),
      ]),
    )
    return { success: true }
  })

// ---------------------------------------------------------------------------
// Library: people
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
    await requireAdmin()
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
      if (extractPgErrorCode(error) === '23505') throw new Error(`"${data.name}" already exists in this division.`)
      if (extractPgErrorCode(error) === '23503') throw new Error('Selected division does not exist.')
      throw error
    }
  })

const bulkCreatePeopleSchema = z.object({ divisionId: uuid(), names: z.array(z.string()) })

export const bulkCreatePeople = createServerFn({ method: 'POST' })
  .validator(bulkCreatePeopleSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    const [division] = await db
      .select({ id: divisions.id })
      .from(divisions)
      .where(eq(divisions.id, data.divisionId))
      .limit(1)
    if (!division) throw new Error('Selected division does not exist.')

    const existingPeople = await db
      .select({ name: people.name })
      .from(people)
      .where(eq(people.divisionId, data.divisionId))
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
    await requireAdmin()
    const db = getDb()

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
      if (extractPgErrorCode(error) === '23505') throw new Error(`"${data.name}" already exists in the selected division.`)
      if (extractPgErrorCode(error) === '23503') throw new Error('Selected division does not exist.')
      throw error
    }
  })

export const deletePerson = createServerFn({ method: 'POST' })
  .validator(byIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()
    const deleted = await db.delete(people).where(eq(people.id, data.id)).returning({ id: people.id })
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
    await requireAdmin()
    const db = getDb()

    const existing = await db.select({ sortOrder: categories.sortOrder }).from(categories)
    const sortOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1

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
    if (data.attachToSessionId) {
      await requireSession(data.attachToSessionId)
      const sessionSortOrder = await nextSessionCategorySortOrder(data.attachToSessionId)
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
    await requireAdmin()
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
    await requireAdmin()
    const db = getDb()
    // Cascades to every session's ballot entry and the votes cast in it.
    const deleted = await db.delete(categories).where(eq(categories.id, data.id)).returning({ id: categories.id })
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
    const currentResult = gradeCategory({ ...targetCategory, adminTiebreakWinnerPersonId: null }, voteInputs)
    const isEligibleFinalist =
      currentResult.tiedFinalists.length > 1 &&
      currentResult.tiedFinalists.some((finalist) => finalist.personId === data.personId)
    if (!isEligibleFinalist) {
      throw new Error('Selected nominee is not currently among the tied finalists for this category.')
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
      .where(and(eq(sessionCategories.sessionId, data.sessionId), eq(sessionCategories.categoryId, data.categoryId)))
      .returning()

    if (!updated) throw new Error('This category is not part of the session.')
    return {
      sessionId: updated.sessionId,
      categoryId: updated.categoryId,
      adminTiebreakWinnerPersonId: updated.adminTiebreakWinnerPersonId,
      adminTiebreakNote: updated.adminTiebreakNote,
      adminTiebreakDecidedBy: updated.adminTiebreakDecidedBy,
      adminTiebreakDecidedAt: updated.adminTiebreakDecidedAt ? updated.adminTiebreakDecidedAt.toISOString() : null,
    }
  })

export const clearAdminTiebreakWinner = createServerFn({ method: 'POST' })
  .validator(sessionCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin()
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
      .where(and(eq(sessionCategories.sessionId, data.sessionId), eq(sessionCategories.categoryId, data.categoryId)))
      .returning({ categoryId: sessionCategories.categoryId })

    if (!updated) throw new Error('This category is not part of the session.')
    return { sessionId: data.sessionId, categoryId: updated.categoryId }
  })

