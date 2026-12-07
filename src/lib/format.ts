const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** A, B, ... Z, then AA, AB, ... for long lists. Only A–Z get a keyboard shortcut. */
export function optionLetter(index: number): string {
  if (index < LETTERS.length) return LETTERS[index]
  const first = Math.floor(index / LETTERS.length) - 1
  const second = index % LETTERS.length
  return `${LETTERS[first] ?? 'Z'}${LETTERS[second]}`
}

/** Maps a single-letter key press to a visible option index, or -1. */
export function letterKeyToIndex(key: string): number {
  if (key.length !== 1) return -1
  return LETTERS.indexOf(key.toUpperCase())
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function formatDateTime(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: 'full',
    timeStyle: 'short',
  },
): string {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, options).format(date)
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  return fallback
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}
