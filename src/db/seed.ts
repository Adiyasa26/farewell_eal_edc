import { and, count, eq } from 'drizzle-orm'
import { getDb, isDatabaseConfigured } from './index'
import {
  DEFAULT_NOMINEE_GROUP_NAME,
  DEFAULT_SESSION_NAME,
  DEFAULT_SESSION_SUBTITLE,
  categories,
  divisions,
  nomineeGroups,
  people,
  sessionCategories,
  sessions,
} from './schema'

const SEED_DIVISIONS: Array<{
  name: string
  description: string
  sortOrder: number
  members: Array<{ name: string; roleTitle: string }>
}> = [
  {
    name: 'Frontend Developer',
    description: 'Web interfaces, design systems, and client experiences',
    sortOrder: 1,
    members: [
      { name: 'Raka Pratama', roleTitle: 'Senior Frontend Engineer' },
      { name: 'Nadia Kusuma', roleTitle: 'Frontend Engineer' },
      { name: 'Dimas Saputra', roleTitle: 'UI Engineer' },
    ],
  },
  {
    name: 'Backend Engineer',
    description: 'APIs, distributed services, and data pipelines',
    sortOrder: 2,
    members: [
      { name: 'Bima Santoso', roleTitle: 'Staff Backend Engineer' },
      { name: 'Tania Wijaya', roleTitle: 'Backend Engineer' },
      { name: 'Fajar Hidayat', roleTitle: 'Platform Engineer' },
    ],
  },
  {
    name: 'Product & Design',
    description: 'Product strategy, UX research, and visual craft',
    sortOrder: 3,
    members: [
      { name: 'Alya Rahma', roleTitle: 'Product Manager' },
      { name: 'Kevin Gunawan', roleTitle: 'Lead Product Designer' },
      { name: 'Sinta Lestari', roleTitle: 'UX Researcher' },
    ],
  },
  {
    name: 'QA & Release',
    description: 'Quality engineering, test automation, and release reliability',
    sortOrder: 4,
    members: [
      { name: 'Yoga Permana', roleTitle: 'QA Automation Lead' },
      { name: 'Putri Wulandari', roleTitle: 'QA Engineer' },
      { name: 'Hendra Kurniawan', roleTitle: 'Release Engineer' },
    ],
  },
  {
    name: 'People & Ops',
    description: 'Culture, workplace operations, and team enablement',
    sortOrder: 5,
    members: [
      { name: 'Maya Sari', roleTitle: 'People Partner' },
      { name: 'Rizky Maulana', roleTitle: 'Operations Specialist' },
      { name: 'Dina Kartika', roleTitle: 'Event & Culture Coordinator' },
    ],
  },
]

const SEED_CATEGORIES: Array<{
  title: string
  description: string
  emoji: string
  sortOrder: number
}> = [
  {
    title: 'Si Paling Pagi',
    description:
      'Always the first one online or at the office, ready before everyone else has had their coffee.',
    emoji: '🌅',
    sortOrder: 1,
  },
  {
    title: 'Most Helpful Teammate',
    description:
      'Never hesitates to jump on a call, unblock a colleague, or lend a hand across teams.',
    emoji: '🤝',
    sortOrder: 2,
  },
  {
    title: 'Silent Carry',
    description:
      'Quietly keeps critical projects moving smoothly behind the scenes without seeking the spotlight.',
    emoji: '🛡️',
    sortOrder: 3,
  },
  {
    title: 'Best Event Energy',
    description:
      'Brings warmth, laughter, and unforgettable energy to every gathering, sprint demo, and celebration.',
    emoji: '🎉',
    sortOrder: 4,
  },
]

export async function seedDatabase() {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'DATABASE_URL is not set. Please set DATABASE_URL before running db:seed.',
    )
  }

  const db = getDb()

  // 1. Default nominee group + its divisions and people (idempotent by group & name)
  await db
    .insert(nomineeGroups)
    .values({ name: DEFAULT_NOMINEE_GROUP_NAME })
    .onConflictDoNothing({ target: nomineeGroups.name })

  const [groupRow] = await db
    .select({ id: nomineeGroups.id })
    .from(nomineeGroups)
    .where(eq(nomineeGroups.name, DEFAULT_NOMINEE_GROUP_NAME))
    .limit(1)

  if (!groupRow) {
    throw new Error('Failed to create or locate the default nominee group.')
  }
  const groupId = groupRow.id

  for (const divisionSeed of SEED_DIVISIONS) {
    await db
      .insert(divisions)
      .values({
        groupId,
        name: divisionSeed.name,
        description: divisionSeed.description,
        sortOrder: divisionSeed.sortOrder,
      })
      .onConflictDoNothing({ target: [divisions.groupId, divisions.name] })

    const [divisionRow] = await db
      .select()
      .from(divisions)
      .where(
        and(eq(divisions.groupId, groupId), eq(divisions.name, divisionSeed.name)),
      )
      .limit(1)

    if (!divisionRow) continue

    for (const member of divisionSeed.members) {
      await db
        .insert(people)
        .values({
          divisionId: divisionRow.id,
          name: member.name,
          roleTitle: member.roleTitle,
        })
        .onConflictDoNothing({ target: [people.divisionId, people.name] })
    }
  }

  // 2. Reusable library: award categories (idempotent by title)
  const existingCategories = await db.select().from(categories)
  const categoryIdByTitle = new Map(
    existingCategories.map((c) => [c.title.trim().toLowerCase(), c.id]),
  )

  for (const categorySeed of SEED_CATEGORIES) {
    const key = categorySeed.title.trim().toLowerCase()
    if (categoryIdByTitle.has(key)) continue
    const [created] = await db
      .insert(categories)
      .values({
        title: categorySeed.title,
        description: categorySeed.description,
        emoji: categorySeed.emoji,
        sortOrder: categorySeed.sortOrder,
      })
      .returning({ id: categories.id })
    if (created) categoryIdByTitle.set(key, created.id)
  }

  // 3. Default active session, only when no session exists at all
  const [{ total: sessionCount }] = await db
    .select({ total: count() })
    .from(sessions)

  let sessionId: string | null = null
  if (sessionCount === 0) {
    const [created] = await db
      .insert(sessions)
      .values({
        name: DEFAULT_SESSION_NAME,
        subtitle: DEFAULT_SESSION_SUBTITLE,
        nomineeGroupId: groupId,
        isActive: true,
      })
      .returning({ id: sessions.id })
    sessionId = created?.id ?? null
  } else {
    const [active] = await db
      .select({ id: sessions.id, nomineeGroupId: sessions.nomineeGroupId })
      .from(sessions)
      .where(eq(sessions.isActive, true))
      .limit(1)
    sessionId = active?.id ?? null
    if (active && active.nomineeGroupId === null) {
      await db
        .update(sessions)
        .set({ nomineeGroupId: groupId, updatedAt: new Date() })
        .where(eq(sessions.id, active.id))
    }
  }

  // 4. Link the seeded categories into the default (or currently active) session
  if (sessionId) {
    for (const categorySeed of SEED_CATEGORIES) {
      const categoryId = categoryIdByTitle.get(categorySeed.title.trim().toLowerCase())
      if (!categoryId) continue
      const [linked] = await db
        .select({ id: sessionCategories.id })
        .from(sessionCategories)
        .where(
          and(
            eq(sessionCategories.sessionId, sessionId),
            eq(sessionCategories.categoryId, categoryId),
          ),
        )
        .limit(1)
      if (linked) continue
      await db.insert(sessionCategories).values({
        sessionId,
        categoryId,
        sortOrder: categorySeed.sortOrder,
        isEnabled: true,
      })
    }
  }

  console.log(
    `Seed completed: ${SEED_DIVISIONS.length} divisions, ${SEED_DIVISIONS.reduce((acc, d) => acc + d.members.length, 0)} people, ${SEED_CATEGORIES.length} categories ensured${sessionId ? ' and linked into the active session' : ' (no active session to link into)'}.`,
  )
}

if (import.meta.main) {
  seedDatabase()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Seed failed:', error)
      process.exit(1)
    })
}
