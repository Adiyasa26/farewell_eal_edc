import {
  boolean,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

export const eventSettings = pgTable('event_settings', {
  id: text('id').primaryKey().default('default'),
  eventName: text('event_name').notNull().default('Company Farewell Awards'),
  eventSubtitle: text('event_subtitle')
    .notNull()
    .default('Celebrate the people who made this journey unforgettable.'),
  votingOpen: boolean('voting_open').notNull().default(true),
  resultsOpen: boolean('results_open').notNull().default(false),
  resultsRevealAt: timestamp('results_reveal_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const divisions = pgTable('divisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  description: text('description'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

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
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('people_division_id_name_idx').on(table.divisionId, table.name),
  ],
)

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull(),
  description: text('description'),
  emoji: text('emoji'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  adminTiebreakWinnerPersonId: uuid('admin_tiebreak_winner_person_id').references(
    () => people.id,
    { onDelete: 'set null' },
  ),
  adminTiebreakNote: text('admin_tiebreak_note'),
  adminTiebreakDecidedBy: text('admin_tiebreak_decided_by'),
  adminTiebreakDecidedAt: timestamp('admin_tiebreak_decided_at', {
    withTimezone: true,
  }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const voterProfiles = pgTable('voter_profiles', {
  clerkUserId: text('clerk_user_id').primaryKey(),
  email: text('email'),
  displayName: text('display_name'),
  avatarUrl: text('avatar_url'),
  divisionId: uuid('division_id')
    .notNull()
    .references(() => divisions.id, { onDelete: 'restrict' }),
  hasSubmitted: boolean('has_submitted').notNull().default(false),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const nominations = pgTable(
  'nominations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    voterClerkUserId: text('voter_clerk_user_id')
      .notNull()
      .references(() => voterProfiles.clerkUserId, { onDelete: 'cascade' }),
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
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('nominations_voter_category_idx').on(
      table.voterClerkUserId,
      table.categoryId,
    ),
  ],
)

export type EventSettingsRow = typeof eventSettings.$inferSelect
export type DivisionRow = typeof divisions.$inferSelect
export type PersonRow = typeof people.$inferSelect
export type CategoryRow = typeof categories.$inferSelect
export type VoterProfileRow = typeof voterProfiles.$inferSelect
export type NominationRow = typeof nominations.$inferSelect
