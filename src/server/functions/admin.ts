import { createServerFn } from '@tanstack/react-start'
import { asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getDb } from '@/db'
import {
  categories,
  divisions,
  eventSettings,
  people,
  voterProfiles,
} from '@/db/schema'
import {
  gradeAllCategories,
  gradeCategory,
  isResultsUnlocked,
} from '@/lib/grading'
import { requireAdmin } from '@/server/auth'
import {
  extractPgErrorCode,
  getOrEnsureEventSettings,
  loadGradingInputs,
} from '@/server/db-helpers'

export const getAdminDashboardData = createServerFn({ method: 'GET' }).handler(
  async () => {
    const admin = await requireAdmin()
    const db = getDb()

    const [
      settingsRow,
      divisionRows,
      peopleRows,
      categoryRows,
      voterRows,
      gradingData,
    ] = await Promise.all([
      getOrEnsureEventSettings(),
      db
        .select()
        .from(divisions)
        .orderBy(asc(divisions.sortOrder), asc(divisions.name)),
      db.select().from(people).orderBy(asc(people.name)),
      db
        .select()
        .from(categories)
        .orderBy(asc(categories.sortOrder), asc(categories.createdAt)),
      db.select().from(voterProfiles),
      loadGradingInputs({ onlyActiveCategories: true }),
    ])

    const divisionNameMap = new Map(divisionRows.map((d) => [d.id, d.name]))
    const divisionSortMap = new Map(divisionRows.map((d) => [d.id, d.sortOrder]))

    const peopleCountByDivision = new Map<string, number>()
    for (const person of peopleRows) {
      peopleCountByDivision.set(
        person.divisionId,
        (peopleCountByDivision.get(person.divisionId) ?? 0) + 1,
      )
    }

    const voterCountByDivision = new Map<string, number>()
    const submittedCountByDivision = new Map<string, number>()
    let totalSubmissions = 0

    for (const voter of voterRows) {
      voterCountByDivision.set(
        voter.divisionId,
        (voterCountByDivision.get(voter.divisionId) ?? 0) + 1,
      )
      if (voter.hasSubmitted) {
        totalSubmissions += 1
        submittedCountByDivision.set(
          voter.divisionId,
          (submittedCountByDivision.get(voter.divisionId) ?? 0) + 1,
        )
      }
    }

    const { results, summary } = gradeAllCategories(
      gradingData.categoryInputs,
      gradingData.voteInputs,
    )

    const enrichedPeople = [...peopleRows]
      .sort((a, b) => {
        const divOrderDiff =
          (divisionSortMap.get(a.divisionId) ?? 0) -
          (divisionSortMap.get(b.divisionId) ?? 0)
        if (divOrderDiff !== 0) return divOrderDiff
        const divNameDiff = (
          divisionNameMap.get(a.divisionId) ?? ''
        ).localeCompare(divisionNameMap.get(b.divisionId) ?? '')
        if (divNameDiff !== 0) return divNameDiff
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
      adminOrg: {
        id: admin.adminOrgId,
        name: admin.adminOrgName,
        slug: admin.adminOrgSlug,
      },
      settings: {
        id: settingsRow.id,
        eventName: settingsRow.eventName,
        eventSubtitle: settingsRow.eventSubtitle,
        votingOpen: settingsRow.votingOpen,
        resultsOpen: settingsRow.resultsOpen,
        resultsRevealAt: settingsRow.resultsRevealAt
          ? settingsRow.resultsRevealAt.toISOString()
          : null,
        isResultsOpen: isResultsUnlocked(settingsRow),
        updatedAt: settingsRow.updatedAt.toISOString(),
      },
      divisions: divisionRows.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        sortOrder: d.sortOrder,
        peopleCount: peopleCountByDivision.get(d.id) ?? 0,
        voterCount: voterCountByDivision.get(d.id) ?? 0,
        submittedVoterCount: submittedCountByDivision.get(d.id) ?? 0,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
      people: enrichedPeople,
      categories: categoryRows.map((c) => ({
        id: c.id,
        title: c.title,
        description: c.description,
        emoji: c.emoji,
        sortOrder: c.sortOrder,
        isActive: c.isActive,
        adminTiebreakWinnerPersonId: c.adminTiebreakWinnerPersonId,
        adminTiebreakNote: c.adminTiebreakNote,
        adminTiebreakDecidedBy: c.adminTiebreakDecidedBy,
        adminTiebreakDecidedAt: c.adminTiebreakDecidedAt
          ? c.adminTiebreakDecidedAt.toISOString()
          : null,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      totalVoters: voterRows.length,
      totalSubmissions,
      voterDivisionBreakdown: divisionRows.map((d) => ({
        divisionId: d.id,
        divisionName: d.name,
        registeredVoters: voterCountByDivision.get(d.id) ?? 0,
        submittedVoters: submittedCountByDivision.get(d.id) ?? 0,
      })),
      results,
      summary,
    }
  },
)

const updateEventSettingsSchema = z.object({
  eventName: z.string().trim().min(1, 'Event name is required.').max(160),
  eventSubtitle: z.string().trim().max(400),
  votingOpen: z.boolean(),
  resultsOpen: z.boolean(),
  resultsRevealAt: z.string().nullable().optional(),
})

export const updateEventSettings = createServerFn({ method: 'POST' })
  .validator(updateEventSettingsSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    let revealAtDate: Date | null = null
    if (data.resultsRevealAt && data.resultsRevealAt.trim().length > 0) {
      const parsed = new Date(data.resultsRevealAt)
      if (!Number.isFinite(parsed.getTime())) {
        throw new Error('Invalid results reveal date/time format.')
      }
      revealAtDate = parsed
    }

    const now = new Date()

    await db
      .insert(eventSettings)
      .values({
        id: 'default',
        eventName: data.eventName,
        eventSubtitle: data.eventSubtitle,
        votingOpen: data.votingOpen,
        resultsOpen: data.resultsOpen,
        resultsRevealAt: revealAtDate,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: eventSettings.id,
        set: {
          eventName: data.eventName,
          eventSubtitle: data.eventSubtitle,
          votingOpen: data.votingOpen,
          resultsOpen: data.resultsOpen,
          resultsRevealAt: revealAtDate,
          updatedAt: now,
        },
      })

    return {
      eventName: data.eventName,
      eventSubtitle: data.eventSubtitle,
      votingOpen: data.votingOpen,
      resultsOpen: data.resultsOpen,
      resultsRevealAt: revealAtDate ? revealAtDate.toISOString() : null,
      isResultsOpen: isResultsUnlocked({
        resultsOpen: data.resultsOpen,
        resultsRevealAt: revealAtDate,
      }),
      updatedAt: now.toISOString(),
    }
  })

const createDivisionSchema = z.object({
  name: z.string().trim().min(1, 'Division name is required.').max(120),
  description: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.number().int().optional(),
})

export const createDivision = createServerFn({ method: 'POST' })
  .validator(createDivisionSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    let sortOrder = data.sortOrder
    if (sortOrder === undefined) {
      const existing = await db.select({ sortOrder: divisions.sortOrder }).from(divisions)
      sortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1
    }

    try {
      const [created] = await db
        .insert(divisions)
        .values({
          name: data.name,
          description: data.description || null,
          sortOrder,
        })
        .returning()

      return {
        id: created.id,
        name: created.name,
        description: created.description,
        sortOrder: created.sortOrder,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`A division named "${data.name}" already exists.`)
      }
      throw error
    }
  })

const updateDivisionSchema = z.object({
  id: z.string().uuid(),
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

      if (!updated) {
        throw new Error('Division not found.')
      }

      return {
        id: updated.id,
        name: updated.name,
        description: updated.description,
        sortOrder: updated.sortOrder,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(`A division named "${data.name}" already exists.`)
      }
      throw error
    }
  })

const deleteByIdSchema = z.object({
  id: z.string().uuid(),
})

export const deleteDivision = createServerFn({ method: 'POST' })
  .validator(deleteByIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    try {
      const deleted = await db
        .delete(divisions)
        .where(eq(divisions.id, data.id))
        .returning({ id: divisions.id })

      if (deleted.length === 0) {
        throw new Error('Division not found.')
      }

      return { deletedId: data.id }
    } catch (error) {
      if (extractPgErrorCode(error) === '23503') {
        throw new Error(
          'Cannot delete this division because voters or submitted nominations are still linked to it.',
        )
      }
      throw error
    }
  })

const reorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()).min(1),
})

export const reorderDivisions = createServerFn({ method: 'POST' })
  .validator(reorderSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()
    const now = new Date()

    await Promise.all(
      data.orderedIds.map((id, index) =>
        db
          .update(divisions)
          .set({ sortOrder: index + 1, updatedAt: now })
          .where(eq(divisions.id, id)),
      ),
    )

    return { success: true }
  })

const createPersonSchema = z.object({
  divisionId: z.string().uuid(),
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
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(
          `"${data.name}" already exists in this division.`,
        )
      }
      if (extractPgErrorCode(error) === '23503') {
        throw new Error('Selected division does not exist.')
      }
      throw error
    }
  })

const bulkCreatePeopleSchema = z.object({
  divisionId: z.string().uuid(),
  names: z.array(z.string()),
})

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

    if (!division) {
      throw new Error('Selected division does not exist.')
    }

    const existingPeople = await db
      .select({ name: people.name })
      .from(people)
      .where(eq(people.divisionId, data.divisionId))

    const existingNormalized = new Set(
      existingPeople.map((p) => p.name.trim().toLowerCase()),
    )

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
      toInsert.push({
        divisionId: data.divisionId,
        name: cleaned,
      })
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
      .returning({
        id: people.id,
        name: people.name,
        divisionId: people.divisionId,
      })

    return {
      createdCount: inserted.length,
      skippedCount: skippedCount + (toInsert.length - inserted.length),
      created: inserted,
    }
  })

const updatePersonSchema = z.object({
  id: z.string().uuid(),
  divisionId: z.string().uuid(),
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

      if (!updated) {
        throw new Error('Person not found.')
      }

      return {
        id: updated.id,
        divisionId: updated.divisionId,
        name: updated.name,
        roleTitle: updated.roleTitle,
        avatarUrl: updated.avatarUrl,
      }
    } catch (error) {
      if (extractPgErrorCode(error) === '23505') {
        throw new Error(
          `"${data.name}" already exists in the selected division.`,
        )
      }
      if (extractPgErrorCode(error) === '23503') {
        throw new Error('Selected division does not exist.')
      }
      throw error
    }
  })

export const deletePerson = createServerFn({ method: 'POST' })
  .validator(deleteByIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    const deleted = await db
      .delete(people)
      .where(eq(people.id, data.id))
      .returning({ id: people.id })

    if (deleted.length === 0) {
      throw new Error('Person not found.')
    }

    return { deletedId: data.id }
  })

const createCategorySchema = z.object({
  title: z.string().trim().min(1, 'Category title is required.').max(140),
  description: z.string().trim().max(400).nullable().optional(),
  emoji: z.string().trim().max(16).nullable().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
})

export const createCategory = createServerFn({ method: 'POST' })
  .validator(createCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    let sortOrder = data.sortOrder
    if (sortOrder === undefined) {
      const existing = await db
        .select({ sortOrder: categories.sortOrder })
        .from(categories)
      sortOrder =
        existing.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1
    }

    const [created] = await db
      .insert(categories)
      .values({
        title: data.title,
        description: data.description || null,
        emoji: data.emoji || null,
        sortOrder,
        isActive: data.isActive ?? true,
      })
      .returning()

    return {
      id: created.id,
      title: created.title,
      description: created.description,
      emoji: created.emoji,
      sortOrder: created.sortOrder,
      isActive: created.isActive,
    }
  })

const updateCategorySchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1, 'Category title is required.').max(140),
  description: z.string().trim().max(400).nullable().optional(),
  emoji: z.string().trim().max(16).nullable().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
})

export const updateCategory = createServerFn({ method: 'POST' })
  .validator(updateCategorySchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    const [updated] = await db
      .update(categories)
      .set({
        title: data.title,
        description: data.description ?? null,
        emoji: data.emoji ?? null,
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(categories.id, data.id))
      .returning()

    if (!updated) {
      throw new Error('Category not found.')
    }

    return {
      id: updated.id,
      title: updated.title,
      description: updated.description,
      emoji: updated.emoji,
      sortOrder: updated.sortOrder,
      isActive: updated.isActive,
    }
  })

export const deleteCategory = createServerFn({ method: 'POST' })
  .validator(deleteByIdSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    const deleted = await db
      .delete(categories)
      .where(eq(categories.id, data.id))
      .returning({ id: categories.id })

    if (deleted.length === 0) {
      throw new Error('Category not found.')
    }

    return { deletedId: data.id }
  })

export const reorderCategories = createServerFn({ method: 'POST' })
  .validator(reorderSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()
    const now = new Date()

    await Promise.all(
      data.orderedIds.map((id, index) =>
        db
          .update(categories)
          .set({ sortOrder: index + 1, updatedAt: now })
          .where(eq(categories.id, id)),
      ),
    )

    return { success: true }
  })

const setAdminTiebreakWinnerSchema = z.object({
  categoryId: z.string().uuid(),
  personId: z.string().uuid(),
  note: z.string().trim().max(500).nullable().optional(),
})

export const setAdminTiebreakWinner = createServerFn({ method: 'POST' })
  .validator(setAdminTiebreakWinnerSchema)
  .handler(async ({ data }) => {
    const admin = await requireAdmin()
    const db = getDb()

    const { categoryInputs, voteInputs } = await loadGradingInputs({
      categoryIds: [data.categoryId],
    })

    const targetCategory = categoryInputs[0]
    if (!targetCategory) {
      throw new Error('Category not found.')
    }

    // Recompute current standings ignoring any previous tiebreak selection to verify T2
    const currentResult = gradeCategory(
      { ...targetCategory, adminTiebreakWinnerPersonId: null },
      voteInputs,
    )

    const isEligibleFinalist =
      currentResult.tiedFinalists.length > 1 &&
      currentResult.tiedFinalists.some((f) => f.personId === data.personId)

    if (!isEligibleFinalist) {
      throw new Error(
        'Selected nominee is not currently among the tied finalists for this category.',
      )
    }

    const now = new Date()
    const decidedBy = admin.displayName ?? admin.email ?? admin.userId

    const [updated] = await db
      .update(categories)
      .set({
        adminTiebreakWinnerPersonId: data.personId,
        adminTiebreakNote: data.note || null,
        adminTiebreakDecidedBy: decidedBy,
        adminTiebreakDecidedAt: now,
        updatedAt: now,
      })
      .where(eq(categories.id, data.categoryId))
      .returning()

    if (!updated) {
      throw new Error('Category not found.')
    }

    return {
      categoryId: updated.id,
      adminTiebreakWinnerPersonId: updated.adminTiebreakWinnerPersonId,
      adminTiebreakNote: updated.adminTiebreakNote,
      adminTiebreakDecidedBy: updated.adminTiebreakDecidedBy,
      adminTiebreakDecidedAt: updated.adminTiebreakDecidedAt
        ? updated.adminTiebreakDecidedAt.toISOString()
        : null,
    }
  })

const clearAdminTiebreakSchema = z.object({
  categoryId: z.string().uuid(),
})

export const clearAdminTiebreakWinner = createServerFn({ method: 'POST' })
  .validator(clearAdminTiebreakSchema)
  .handler(async ({ data }) => {
    await requireAdmin()
    const db = getDb()

    const [updated] = await db
      .update(categories)
      .set({
        adminTiebreakWinnerPersonId: null,
        adminTiebreakNote: null,
        adminTiebreakDecidedBy: null,
        adminTiebreakDecidedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, data.categoryId))
      .returning({ id: categories.id })

    if (!updated) {
      throw new Error('Category not found.')
    }

    return { categoryId: updated.id }
  })
