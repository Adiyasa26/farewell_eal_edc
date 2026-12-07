import { afterEach, describe, expect, it } from 'bun:test'
import {
  getAdminClerkOrgIds,
  getClerkPublishableKey,
  getClerkSecretKey,
  getDatabaseUrl,
  getEnvConfigStatus,
} from '../env'
import {
  formatDateTime,
  getErrorMessage,
  getInitials,
  letterKeyToIndex,
  optionLetter,
  pluralize,
} from '../format'

describe('format helpers', () => {
  it('generates option letters A-Z and multi-letter AA/AB labels', () => {
    expect(optionLetter(0)).toBe('A')
    expect(optionLetter(1)).toBe('B')
    expect(optionLetter(25)).toBe('Z')
    expect(optionLetter(26)).toBe('AA')
    expect(optionLetter(27)).toBe('AB')
    expect(optionLetter(51)).toBe('AZ')
    expect(optionLetter(52)).toBe('BA')
  })

  it('maps single letter keys case-insensitively and rejects non-letters', () => {
    expect(letterKeyToIndex('a')).toBe(0)
    expect(letterKeyToIndex('Z')).toBe(25)
    expect(letterKeyToIndex('m')).toBe(12)
    expect(letterKeyToIndex('1')).toBe(-1)
    expect(letterKeyToIndex('Enter')).toBe(-1)
    expect(letterKeyToIndex('')).toBe(-1)
  })

  it('computes initials cleanly for single, multi-word, and empty names', () => {
    expect(getInitials('Raka Pratama')).toBe('RP')
    expect(getInitials('  Alya   Putri   Rahma ')).toBe('AR')
    expect(getInitials('Bima')).toBe('BI')
    expect(getInitials('X')).toBe('X')
    expect(getInitials('')).toBe('?')
    expect(getInitials('   ')).toBe('?')
    expect(getInitials(null)).toBe('?')
    expect(getInitials(undefined)).toBe('?')
  })

  it('formats valid dates and returns empty string for nullish or invalid inputs', () => {
    expect(formatDateTime(null)).toBe('')
    expect(formatDateTime(undefined)).toBe('')
    expect(formatDateTime('not-a-date')).toBe('')
    const formatted = formatDateTime('2026-12-07T12:00:00.000Z', {
      year: 'numeric',
      timeZone: 'UTC',
    })
    expect(formatted).toBe('2026')
  })

  it('extracts error messages from Error, string, plain object, and falls back safely', () => {
    expect(getErrorMessage(new Error('Boom'))).toBe('Boom')
    expect(getErrorMessage('Plain failure')).toBe('Plain failure')
    expect(getErrorMessage({ message: 'Object failure' })).toBe('Object failure')
    expect(getErrorMessage({ message: '' }, 'Custom fallback')).toBe('Custom fallback')
    expect(getErrorMessage(null, 'Custom fallback')).toBe('Custom fallback')
    expect(getErrorMessage(undefined)).toBe('Something went wrong. Please try again.')
  })

  it('pluralizes singular and plural counts accurately', () => {
    expect(pluralize(0, 'vote')).toBe('0 votes')
    expect(pluralize(1, 'vote')).toBe('1 vote')
    expect(pluralize(5, 'vote')).toBe('5 votes')
    expect(pluralize(1, 'category', 'categories')).toBe('1 category')
    expect(pluralize(3, 'category', 'categories')).toBe('3 categories')
  })
})

describe('env helpers', () => {
  const ORIGINAL_ENV = {
    DATABASE_URL: process.env.DATABASE_URL,
    VITE_CLERK_PUBLISHABLE_KEY: process.env.VITE_CLERK_PUBLISHABLE_KEY,
    CLERK_PUBLISHABLE_KEY: process.env.CLERK_PUBLISHABLE_KEY,
    CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
    ADMIN_CLERK_ORG_IDS: process.env.ADMIN_CLERK_ORG_IDS,
  }

  afterEach(() => {
    for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
      if (value === undefined) {
        delete process.env[key]
      } else {
        process.env[key] = value
      }
    }
  })

  it('parses comma-separated ADMIN_CLERK_ORG_IDS and ignores empty entries', () => {
    delete process.env.ADMIN_CLERK_ORG_IDS
    expect(getAdminClerkOrgIds()).toEqual([])

    process.env.ADMIN_CLERK_ORG_IDS = '  org_123 , , committee-admins , org_456  '
    expect(getAdminClerkOrgIds()).toEqual([
      'org_123',
      'committee-admins',
      'org_456',
    ])
  })

  it('trims env values and reports complete vs partial configuration accurately', () => {
    process.env.DATABASE_URL = '   '
    delete process.env.VITE_CLERK_PUBLISHABLE_KEY
    delete process.env.CLERK_PUBLISHABLE_KEY
    delete process.env.CLERK_SECRET_KEY

    expect(getDatabaseUrl()).toBeUndefined()
    expect(getClerkSecretKey()).toBeUndefined()
    expect(getEnvConfigStatus()).toEqual({
      hasDatabaseUrl: false,
      hasClerkPublishableKey: false,
      hasClerkSecretKey: false,
      isFullyConfigured: false,
    })

    process.env.DATABASE_URL = ' postgresql://user:pass@host/db '
    process.env.VITE_CLERK_PUBLISHABLE_KEY = ' pk_test_123 '
    process.env.CLERK_SECRET_KEY = ' sk_test_456 '

    expect(getDatabaseUrl()).toBe('postgresql://user:pass@host/db')
    expect(getClerkPublishableKey()).toBe('pk_test_123')
    expect(getClerkSecretKey()).toBe('sk_test_456')
    expect(getEnvConfigStatus()).toEqual({
      hasDatabaseUrl: true,
      hasClerkPublishableKey: true,
      hasClerkSecretKey: true,
      isFullyConfigured: true,
    })
  })
})
