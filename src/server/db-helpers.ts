import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { getDb } from '@/db'
import {
  DEFAULT_NOMINEE_GROUP_NAME,
  DEFAULT_SESSION_NAME,
  DEFAULT_SESSION_SUBTITLE,
  categories,
  divisions,
  nomineeGroups,
  people,
  sessionCategories,
  sessionNominations,
  sessionVoters,
  sessions,
  type SessionRow,
} from '@/db/schema'
import { isResultsUnlocked, type CategoryInput, type VoteInput } from '@/lib/grading'
import {
  isSessionResultsPublic,
  normalizeResultsAccessMode,
  type ResultsAccessMode,
} from '@/lib/session-access'

export { DEFAULT_NOMINEE_GROUP_NAME, DEFAULT_SESSION_NAME, DEFAULT_SESSION_SUBTITLE }

/** Serializable session details shared by voter and admin responses. */
export interface PublicSession {
  id: string
  name: string
  subtitle: string
  nomineeGroupId: string | null
  isActive: boolean
  votingOpen: boolean
  resultsOpen: boolean
  resultsRevealAt: string | null
  resultsAccessMode: ResultsAccessMode
  /** Unlocked by the manual switch or the scheduled time (ignores access mode). */
  isResultsUnlocked: boolean
  /** Ordinary voters can see the winners on /results right now. */
  isResultsOpen: boolean
  createdAt: string
  updatedAt: string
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

export function toPublicSession(row: SessionRow): PublicSession {
  return {
    id: row.id,
    name: row.name,
    subtitle: row.subtitle,
    nomineeGroupId: row.nomineeGroupId,
    isActive: row.isActive,
    votingOpen: row.votingOpen,
    resultsOpen: row.resultsOpen,
    resultsRevealAt: row.resultsRevealAt ? row.resultsRevealAt.toISOString() : null,
    resultsAccessMode: normalizeResultsAccessMode(row.resultsAccessMode),
    isResultsUnlocked: isResultsUnlocked(row),
    isResultsOpen: isSessionResultsPublic(row),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Runs statements in one Neon HTTP transaction: all succeed or none apply.
 * (neon-http has no interactive transactions; `batch` is the atomic path.)
 */
export async function runBatch(queries: BatchItem<'pg'>[]): Promise<void> {
  if (queries.length === 0) return
  const [first, ...rest] = queries
  await getDb().batch([first, ...rest])
}

/** Rows that attach every library category to a session. */
export async function buildAllCategoriesSetupRows(sessionId: string) {
  const db = getDb()
  const categoryRows = await db
    .select({ id: categories.id })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.createdAt))

  return {
    categoryRows: categoryRows.map((category, index) => ({
      sessionId,
      categoryId: category.id,
      sortOrder: index + 1,
      isEnabled: true,
    })),
  }
}

/**
 * One-time migration helper for legacy databases where `divisions.group_id` is
 * still NULL. Creates (or reuses) the default nominee group and attaches all
 * legacy divisions and unassigned sessions to it atomically.
 */
export async function ensureLegacyDivisionsBackfilled(): Promise<string | null> {
  const db = getDb()
  const [{ total: ungroupedCount }] = await db
    .select({ total: count() })
    .from(divisions)
    .where(isNull(divisions.groupId))

  if (ungroupedCount === 0) return null

  await db
    .insert(nomineeGroups)
    .values({ name: DEFAULT_NOMINEE_GROUP_NAME })
    .onConflictDoNothing({ target: nomineeGroups.name })

  const [groupRow] = await db
    .select({ id: nomineeGroups.id })
    .from(nomineeGroups)
    .where(eq(nomineeGroups.name, DEFAULT_NOMINEE_GROUP_NAME))
    .limit(1)

  if (!groupRow) return null

  const now = new Date()
  await runBatch([
    db
      .update(divisions)
      .set({ groupId: groupRow.id, updatedAt: now })
      .where(isNull(divisions.groupId)),
    db
      .update(sessions)
      .set({ nomineeGroupId: groupRow.id, updatedAt: now })
      .where(isNull(sessions.nomineeGroupId)),
  ])

  return groupRow.id
}

/**
 * First boot only: when the sessions table is completely empty, create a
 * default active session with the earliest nominee group and all library
 * categories attached. Never runs when sessions exist but none is active.
 */
export async function ensureDefaultSessionIfEmpty(): Promise<SessionRow | null> {
  const db = getDb()
  await ensureLegacyDivisionsBackfilled()

  const [{ total }] = await db.select({ total: count() }).from(sessions)
  if (total > 0) return null

  const sessionId = crypto.randomUUID()
  const [[earliestGroup], { categoryRows }] = await Promise.all([
    db
      .select({ id: nomineeGroups.id })
      .from(nomineeGroups)
      .orderBy(asc(nomineeGroups.createdAt))
      .limit(1),
    buildAllCategoriesSetupRows(sessionId),
  ])

  try {
    await runBatch([
      db.insert(sessions).values({
        id: sessionId,
        name: DEFAULT_SESSION_NAME,
        subtitle: DEFAULT_SESSION_SUBTITLE,
        nomineeGroupId: earliestGroup?.id ?? null,
        isActive: true,
      }),
      ...(categoryRows.length > 0 ? [db.insert(sessionCategories).values(categoryRows)] : []),
    ])
  } catch (error) {
    // A concurrent first request already created the active session.
    if (extractPgErrorCode(error) !== '23505') throw error
  }

  const [active] = await db.select().from(sessions).where(eq(sessions.isActive, true)).limit(1)
  return active ?? null
}

/** The session live to voters, or `null` when every session is deactivated. */
export async function getActiveSession(): Promise<SessionRow | null> {
  const db = getDb()
  const [active] = await db.select().from(sessions).where(eq(sessions.isActive, true)).limit(1)
  if (active) {
    if (active.nomineeGroupId === null) {
      const backfilledId = await ensureLegacyDivisionsBackfilled()
      if (backfilledId) {
        return { ...active, nomineeGroupId: backfilledId }
      }
    }
    return active
  }
  return ensureDefaultSessionIfEmpty()
}

export async function getSessionById(id: string): Promise<SessionRow | null> {
  const db = getDb()
  const [row] = await db.select().from(sessions).where(eq(sessions.id, id)).limit(1)
  return row ?? null
}

export async function countEnabledSessionCategories(sessionId: string): Promise<number> {
  const db = getDb()
  const [row] = await db
    .select({ total: count() })
    .from(sessionCategories)
    .where(and(eq(sessionCategories.sessionId, sessionId), eq(sessionCategories.isEnabled, true)))
  return row?.total ?? 0
}

export async function countSubmittedVoters(sessionId: string): Promise<number> {
  const db = getDb()
  const [row] = await db
    .select({ total: count() })
    .from(sessionVoters)
    .where(and(eq(sessionVoters.sessionId, sessionId), eq(sessionVoters.hasSubmitted, true)))
  return row?.total ?? 0
}

export async function countEnabledSessionNominations(sessionId: string): Promise<number> {
  const db = getDb()
  const [row] = await db
    .select({ total: count() })
    .from(sessionNominations)
    .innerJoin(
      sessionCategories,
      and(
        eq(sessionCategories.sessionId, sessionNominations.sessionId),
        eq(sessionCategories.categoryId, sessionNominations.categoryId),
      ),
    )
    .where(and(eq(sessionNominations.sessionId, sessionId), eq(sessionCategories.isEnabled, true)))
  return row?.total ?? 0
}

export async function getSessionVoterProfile(sessionId: string, clerkUserId: string) {
  const db = getDb()
  const [row] = await db
    .select({
      clerkUserId: sessionVoters.clerkUserId,
      email: sessionVoters.email,
      displayName: sessionVoters.displayName,
      avatarUrl: sessionVoters.avatarUrl,
      divisionId: sessionVoters.divisionId,
      divisionName: divisions.name,
      hasSubmitted: sessionVoters.hasSubmitted,
      submittedAt: sessionVoters.submittedAt,
    })
    .from(sessionVoters)
    .innerJoin(divisions, eq(sessionVoters.divisionId, divisions.id))
    .where(and(eq(sessionVoters.sessionId, sessionId), eq(sessionVoters.clerkUserId, clerkUserId)))
    .limit(1)

  if (!row) return null
  return {
    ...row,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
  }
}

export async function getSubmittedNominationsForUser(
  sessionId: string,
  clerkUserId: string,
): Promise<SubmittedNominationItem[]> {
  const db = getDb()
  const rows = await db
    .select({
      categoryId: sessionNominations.categoryId,
      categoryTitle: categories.title,
      categoryEmoji: categories.emoji,
      categorySortOrder: sessionCategories.sortOrder,
      nomineePersonId: sessionNominations.nomineePersonId,
      nomineeName: people.name,
      nomineeRoleTitle: people.roleTitle,
      nomineeAvatarUrl: people.avatarUrl,
      nomineeDivisionId: sessionNominations.nomineeDivisionId,
      nomineeDivisionName: divisions.name,
      createdAt: sessionNominations.createdAt,
    })
    .from(sessionNominations)
    .innerJoin(categories, eq(sessionNominations.categoryId, categories.id))
    .leftJoin(
      sessionCategories,
      and(
        eq(sessionCategories.sessionId, sessionNominations.sessionId),
        eq(sessionCategories.categoryId, sessionNominations.categoryId),
      ),
    )
    .innerJoin(people, eq(sessionNominations.nomineePersonId, people.id))
    .innerJoin(divisions, eq(sessionNominations.nomineeDivisionId, divisions.id))
    .where(
      and(
        eq(sessionNominations.sessionId, sessionId),
        eq(sessionNominations.voterClerkUserId, clerkUserId),
      ),
    )
    .orderBy(asc(sessionCategories.sortOrder), asc(categories.title))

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

/** Categories (with per-session tie-breakers) and votes for grading one session. */
export async function loadGradingInputs(
  sessionId: string,
  options?: { onlyEnabledCategories?: boolean; categoryIds?: string[] },
): Promise<{ categoryInputs: CategoryInput[]; voteInputs: VoteInput[] }> {
  const db = getDb()
  const requestedCategoryIds = options?.categoryIds

  const voteWhere =
    requestedCategoryIds && requestedCategoryIds.length > 0
      ? and(
          eq(sessionNominations.sessionId, sessionId),
          inArray(sessionNominations.categoryId, requestedCategoryIds),
        )
      : eq(sessionNominations.sessionId, sessionId)

  const [sessionCategoryRows, allVoteRows] = await Promise.all([
    db
      .select({
        id: categories.id,
        title: categories.title,
        description: categories.description,
        emoji: categories.emoji,
        sortOrder: sessionCategories.sortOrder,
        isEnabled: sessionCategories.isEnabled,
        adminTiebreakWinnerPersonId: sessionCategories.adminTiebreakWinnerPersonId,
        adminTiebreakNote: sessionCategories.adminTiebreakNote,
        adminTiebreakDecidedBy: sessionCategories.adminTiebreakDecidedBy,
        adminTiebreakDecidedAt: sessionCategories.adminTiebreakDecidedAt,
      })
      .from(sessionCategories)
      .innerJoin(categories, eq(sessionCategories.categoryId, categories.id))
      .where(eq(sessionCategories.sessionId, sessionId))
      .orderBy(asc(sessionCategories.sortOrder), asc(categories.title)),
    requestedCategoryIds && requestedCategoryIds.length === 0
      ? Promise.resolve([] as VoteInput[])
      : db
          .select({
            categoryId: sessionNominations.categoryId,
            nomineePersonId: sessionNominations.nomineePersonId,
            nomineeName: people.name,
            nomineeRoleTitle: people.roleTitle,
            nomineeAvatarUrl: people.avatarUrl,
            nomineeDivisionId: sessionNominations.nomineeDivisionId,
            nomineeDivisionName: divisions.name,
            voterDivisionId: sessionNominations.voterDivisionId,
          })
          .from(sessionNominations)
          .innerJoin(people, eq(sessionNominations.nomineePersonId, people.id))
          .innerJoin(divisions, eq(sessionNominations.nomineeDivisionId, divisions.id))
          .where(voteWhere),
  ])

  const filtered = sessionCategoryRows.filter((row) => {
    if (options?.onlyEnabledCategories && !row.isEnabled) return false
    if (requestedCategoryIds && !requestedCategoryIds.includes(row.id)) return false
    return true
  })

  const categoryInputs: CategoryInput[] = filtered.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    emoji: row.emoji,
    sortOrder: row.sortOrder,
    isActive: row.isEnabled,
    adminTiebreakWinnerPersonId: row.adminTiebreakWinnerPersonId,
    adminTiebreakNote: row.adminTiebreakNote,
    adminTiebreakDecidedBy: row.adminTiebreakDecidedBy,
    adminTiebreakDecidedAt: row.adminTiebreakDecidedAt
      ? row.adminTiebreakDecidedAt.toISOString()
      : null,
  }))

  if (categoryInputs.length === 0) {
    return { categoryInputs, voteInputs: [] }
  }

  const targetCategoryIdSet = new Set(categoryInputs.map((row) => row.id))
  const voteInputs = allVoteRows.filter((row) => targetCategoryIdSet.has(row.categoryId))

  return { categoryInputs, voteInputs }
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
