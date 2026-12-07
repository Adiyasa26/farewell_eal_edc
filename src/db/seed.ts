import { eq } from 'drizzle-orm'
import { getDb, isDatabaseConfigured } from './index'
import { categories, divisions, eventSettings, people } from './schema'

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

  // 1. Ensure default event settings row exists
  await db
    .insert(eventSettings)
    .values({
      id: 'default',
      eventName: 'Company Farewell Awards',
      eventSubtitle:
        'Celebrate the people who made this journey unforgettable.',
      votingOpen: true,
      resultsOpen: false,
      resultsRevealAt: null,
    })
    .onConflictDoNothing({ target: eventSettings.id })

  // 2. Seed divisions and their people idempotently
  for (const divisionSeed of SEED_DIVISIONS) {
    await db
      .insert(divisions)
      .values({
        name: divisionSeed.name,
        description: divisionSeed.description,
        sortOrder: divisionSeed.sortOrder,
      })
      .onConflictDoNothing({ target: divisions.name })

    const [divisionRow] = await db
      .select()
      .from(divisions)
      .where(eq(divisions.name, divisionSeed.name))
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

  // 3. Seed sample award categories idempotently by title
  const existingCategories = await db.select().from(categories)
  const existingTitles = new Set(
    existingCategories.map((c) => c.title.trim().toLowerCase()),
  )

  for (const categorySeed of SEED_CATEGORIES) {
    if (!existingTitles.has(categorySeed.title.trim().toLowerCase())) {
      await db.insert(categories).values({
        title: categorySeed.title,
        description: categorySeed.description,
        emoji: categorySeed.emoji,
        sortOrder: categorySeed.sortOrder,
        isActive: true,
      })
    }
  }

  console.log(
    `Seed completed: ${SEED_DIVISIONS.length} divisions, ${SEED_DIVISIONS.reduce((acc, d) => acc + d.members.length, 0)} people, ${SEED_CATEGORIES.length} categories ensured.`,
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
