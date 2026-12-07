import { asc, eq, inArray } from 'drizzle-orm'
import { getDb } from '@/db'
import {
  categories,
  divisions,
  eventSettings,
  nominations,
  people,
  type EventSettingsRow,
} from '@/db/schema'
import type { CategoryInput, VoteInput } from '@/lib/grading'

export const DEFAULT_EVENT_NAME = 'Company Farewell Awards'
export const DEFAULT_EVENT_SUBTITLE =
  'Celebrate the people who made this journey unforgettable.'

export interface PublicEventSettings {
  eventName: string
  eventSubtitle: string
  votingOpen: boolean
  resultsRevealAt: string | null
  isResultsOpen: boolean
}

export interface SubmittedNominationItem {
  categoryId: string
  categoryTitle: string
  categoryEmoji: string | null
  nomineePersonId: string
  nomineeName: string
  nomineeRoleTitle: string | null
  nomineeAvatarUrl: string | null
  nomineeDivisionId: string
  nomineeDivisionName: string
  createdAt: string
}

export async function getOrEnsureEventSettings(): Promise<EventSettingsRow> {
  const db = getDb()
  const [existing] = await db
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.id, 'default'))
    .limit(1)

  if (existing) {
    return existing
  }

  await db
    .insert(eventSettings)
    .values({
      id: 'default',
      eventName: DEFAULT_EVENT_NAME,
      eventSubtitle: DEFAULT_EVENT_SUBTITLE,
      votingOpen: true,
      resultsOpen: false,
      resultsRevealAt: null,
    })
    .onConflictDoNothing({ target: eventSettings.id })

  const [created] = await db
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.id, 'default'))
    .limit(1)

  if (created) {
    return created
  }

  return {
    id: 'default',
    eventName: DEFAULT_EVENT_NAME,
    eventSubtitle: DEFAULT_EVENT_SUBTITLE,
    votingOpen: true,
    resultsOpen: false,
    resultsRevealAt: null,
    updatedAt: new Date(),
  }
}

export async function getSubmittedNominationsForUser(
  clerkUserId: string,
): Promise<SubmittedNominationItem[]> {
  const db = getDb()
  const rows = await db
    .select({
      categoryId: nominations.categoryId,
      categoryTitle: categories.title,
      categoryEmoji: categories.emoji,
      categorySortOrder: categories.sortOrder,
      nomineePersonId: nominations.nomineePersonId,
      nomineeName: people.name,
      nomineeRoleTitle: people.roleTitle,
      nomineeAvatarUrl: people.avatarUrl,
      nomineeDivisionId: nominations.nomineeDivisionId,
      nomineeDivisionName: divisions.name,
      createdAt: nominations.createdAt,
    })
    .from(nominations)
    .innerJoin(categories, eq(nominations.categoryId, categories.id))
    .innerJoin(people, eq(nominations.nomineePersonId, people.id))
    .innerJoin(divisions, eq(nominations.nomineeDivisionId, divisions.id))
    .where(eq(nominations.voterClerkUserId, clerkUserId))
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt))

  return rows.map((row) => ({
    categoryId: row.categoryId,
    categoryTitle: row.categoryTitle,
    categoryEmoji: row.categoryEmoji,
    nomineePersonId: row.nomineePersonId,
    nomineeName: row.nomineeName,
    nomineeRoleTitle: row.nomineeRoleTitle,
    nomineeAvatarUrl: row.nomineeAvatarUrl,
    nomineeDivisionId: row.nomineeDivisionId,
    nomineeDivisionName: row.nomineeDivisionName,
    createdAt: row.createdAt.toISOString(),
  }))
}

export async function loadGradingInputs(options?: {
  onlyActiveCategories?: boolean
  categoryIds?: string[]
}): Promise<{
  categoryInputs: CategoryInput[]
  voteInputs: VoteInput[]
}> {
  const db = getDb()

  const allCategories = await db
    .select()
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt))

  const filteredCategories = allCategories.filter((cat) => {
    if (options?.onlyActiveCategories && !cat.isActive) return false
    if (options?.categoryIds && !options.categoryIds.includes(cat.id)) {
      return false
    }
    return true
  })

  const categoryInputs: CategoryInput[] = filteredCategories.map((cat) => ({
    id: cat.id,
    title: cat.title,
    description: cat.description,
    emoji: cat.emoji,
    sortOrder: cat.sortOrder,
    isActive: cat.isActive,
    adminTiebreakWinnerPersonId: cat.adminTiebreakWinnerPersonId,
    adminTiebreakNote: cat.adminTiebreakNote,
    adminTiebreakDecidedBy: cat.adminTiebreakDecidedBy,
    adminTiebreakDecidedAt: cat.adminTiebreakDecidedAt
      ? cat.adminTiebreakDecidedAt.toISOString()
      : null,
  }))

  const targetCategoryIds = filteredCategories.map((cat) => cat.id)
  if (targetCategoryIds.length === 0) {
    return { categoryInputs, voteInputs: [] }
  }

  const voteRows = await db
    .select({
      categoryId: nominations.categoryId,
      nomineePersonId: nominations.nomineePersonId,
      nomineeName: people.name,
      nomineeRoleTitle: people.roleTitle,
      nomineeAvatarUrl: people.avatarUrl,
      nomineeDivisionId: nominations.nomineeDivisionId,
      nomineeDivisionName: divisions.name,
      voterDivisionId: nominations.voterDivisionId,
    })
    .from(nominations)
    .innerJoin(people, eq(nominations.nomineePersonId, people.id))
    .innerJoin(divisions, eq(nominations.nomineeDivisionId, divisions.id))
    .where(inArray(nominations.categoryId, targetCategoryIds))

  return {
    categoryInputs,
    voteInputs: voteRows,
  }
}

export function extractPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined
  const record = error as {
    code?: unknown
    cause?: { code?: unknown }
  }
  if (typeof record.code === 'string') return record.code
  if (record.cause && typeof record.cause.code === 'string') {
    return record.cause.code
  }
  return undefined
}
