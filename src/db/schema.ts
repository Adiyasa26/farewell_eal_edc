import { sql } from 'drizzle-orm'
import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import type { ResultsAccessMode } from '../lib/session-access'

export type { ResultsAccessMode } from '../lib/session-access'

export const DEFAULT_SESSION_NAME = 'EAL EDC FAREWELL'
export const DEFAULT_SESSION_SUBTITLE =
  'Celebrate the people who made this journey unforgettable.'
export const DEFAULT_NOMINEE_GROUP_NAME = 'EAL EDC Directory'

const createdAt = () =>
  timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()

/** Reusable directory of divisions and people that can be attached to sessions. */
export const nomineeGroups = pgTable('nominee_groups', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/**
 * One awards event. Exactly one session may be active (live to voters);
 * the partial unique index enforces that at the database level.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull().default(DEFAULT_SESSION_NAME),
    subtitle: text('subtitle').notNull().default(DEFAULT_SESSION_SUBTITLE),
    nomineeGroupId: uuid('nominee_group_id').references(() => nomineeGroups.id, {
      onDelete: 'restrict',
    }),
    isActive: boolean('is_active').notNull().default(false),
    votingOpen: boolean('voting_open').notNull().default(true),
    resultsOpen: boolean('results_open').notNull().default(false),
    resultsRevealAt: timestamp('results_reveal_at', { withTimezone: true }),
    resultsAccessMode: text('results_access_mode')
      .$type<ResultsAccessMode>()
      .notNull()
      .default('everyone'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('sessions_single_active_idx')
      .on(table.isActive)
      .where(sql`${table.isActive} = true`),
  ],
)

/** Reusable company directory: divisions scoped to a nominee group. */
export const divisions = pgTable(
  'divisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    groupId: uuid('group_id').references(() => nomineeGroups.id, {
      onDelete: 'cascade',
    }),
    name: text('name').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('divisions_group_id_name_idx').on(table.groupId, table.name),
  ],
)

/** Reusable company directory: people, grouped by division. */
export const people = pgTable(
  'people',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    divisionId: uuid('division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    roleTitle: text('role_title'),
    avatarUrl: text('avatar_url'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('people_division_id_name_idx').on(table.divisionId, table.name),
  ],
)

/** Reusable award category library. */
export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),
  emoji: text('emoji'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
})

/** A session's ballot: library categories with per-session order, toggle and tie-breaker. */
export const sessionCategories = pgTable(
  'session_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    isEnabled: boolean('is_enabled').notNull().default(true),
    adminTiebreakWinnerPersonId: uuid('admin_tiebreak_winner_person_id').references(
      () => people.id,
      { onDelete: 'set null' },
    ),
    adminTiebreakNote: text('admin_tiebreak_note'),
    adminTiebreakDecidedBy: text('admin_tiebreak_decided_by'),
    adminTiebreakDecidedAt: timestamp('admin_tiebreak_decided_at', {
      withTimezone: true,
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('session_categories_session_category_idx').on(
      table.sessionId,
      table.categoryId,
    ),
  ],
)

/** Per-session voter onboarding and the one-time submission lock. */
export const sessionVoters = pgTable(
  'session_voters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    clerkUserId: text('clerk_user_id').notNull(),
    email: text('email'),
    displayName: text('display_name'),
    avatarUrl: text('avatar_url'),
    divisionId: uuid('division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'restrict' }),
    hasSubmitted: boolean('has_submitted').notNull().default(false),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('session_voters_session_user_idx').on(
      table.sessionId,
      table.clerkUserId,
    ),
  ],
)

/** Per-session ballot votes: one nominee per voter per category. */
export const sessionNominations = pgTable(
  'session_nominations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    voterClerkUserId: text('voter_clerk_user_id').notNull(),
    voterDivisionId: uuid('voter_division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'restrict' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    nomineePersonId: uuid('nominee_person_id')
      .notNull()
      .references(() => people.id, { onDelete: 'cascade' }),
    nomineeDivisionId: uuid('nominee_division_id')
      .notNull()
      .references(() => divisions.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('session_nominations_session_voter_category_idx').on(
      table.sessionId,
      table.voterClerkUserId,
      table.categoryId,
    ),
  ],
)

export type NomineeGroupRow = typeof nomineeGroups.$inferSelect
export type SessionRow = typeof sessions.$inferSelect
export type DivisionRow = typeof divisions.$inferSelect
export type PersonRow = typeof people.$inferSelect
export type CategoryRow = typeof categories.$inferSelect
export type SessionCategoryRow = typeof sessionCategories.$inferSelect
export type SessionVoterRow = typeof sessionVoters.$inferSelect
export type SessionNominationRow = typeof sessionNominations.$inferSelect
