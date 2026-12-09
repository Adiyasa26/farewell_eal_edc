/**
 * Pure domain helpers for Nominee Groups, group lifecycle guards, and
 * division-copy / people-merge planning.
 */

/**
 * Picks a unique copy name compared case-insensitively against trimmed
 * `existingNames`. Returns trimmed `baseName` if unused, otherwise
 * `${baseName} (copy)`, `${baseName} (copy 2)`, `${baseName} (copy 3)`, etc.
 */
export function buildCopyName(
  baseName: string,
  existingNames: Iterable<string>,
): string {
  const trimmedBase = baseName.trim()
  const taken = new Set<string>()
  for (const existing of existingNames) {
    taken.add(existing.trim().toLowerCase())
  }

  if (!taken.has(trimmedBase.toLowerCase())) {
    return trimmedBase
  }

  const firstCopy = `${trimmedBase} (copy)`
  if (!taken.has(firstCopy.toLowerCase())) {
    return firstCopy
  }

  let index = 2
  while (true) {
    const candidate = `${trimmedBase} (copy ${index})`
    if (!taken.has(candidate.toLowerCase())) {
      return candidate
    }
    index += 1
  }
}

/**
 * A session's nominee group can only be reassigned before any voter has
 * registered in that session.
 */
export function canChangeSessionNomineeGroup(votersCount: number): boolean {
  return votersCount === 0
}

/**
 * A nominee group can only be deleted when no sessions reference it.
 */
export function canDeleteNomineeGroup(sessionsUsingCount: number): boolean {
  return sessionsUsingCount === 0
}

/**
 * Plans which people from `sourcePeople` should be inserted when merging into a
 * target division. Deduplicates case-insensitively against trimmed
 * `existingNames` and within `sourcePeople`, preserving source order.
 */
export function planDivisionPeopleMerge<T extends { name: string }>(
  sourcePeople: readonly T[],
  existingNames: Iterable<string>,
): { toInsert: T[]; skippedCount: number } {
  const seen = new Set<string>()
  for (const name of existingNames) {
    const key = name.trim().toLowerCase()
    if (key) seen.add(key)
  }

  const toInsert: T[] = []
  let skippedCount = 0

  for (const person of sourcePeople) {
    const key = person.name.trim().toLowerCase()
    if (!key || seen.has(key)) {
      skippedCount += 1
      continue
    }
    seen.add(key)
    toInsert.push(person)
  }

  return { toInsert, skippedCount }
}
