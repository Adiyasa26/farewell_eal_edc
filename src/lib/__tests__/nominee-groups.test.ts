import { describe, expect, it } from 'bun:test'
import {
  buildCopyName,
  canChangeSessionNomineeGroup,
  canDeleteNomineeGroup,
  planDivisionPeopleMerge,
} from '../nominee-groups'

describe('buildCopyName', () => {
  it('returns the trimmed base name when unused', () => {
    expect(buildCopyName('Frontend', [])).toBe('Frontend')
    expect(buildCopyName('  Frontend  ', ['Backend', 'QA'])).toBe('Frontend')
  })

  it('appends "(copy)" when the base name exists, ignoring case and surrounding whitespace', () => {
    expect(buildCopyName('Frontend', ['Frontend'])).toBe('Frontend (copy)')
    expect(buildCopyName('  Frontend ', ['  frontend  '])).toBe('Frontend (copy)')
    expect(buildCopyName('EAL EDC Directory', ['eal edc directory'])).toBe(
      'EAL EDC Directory (copy)',
    )
  })

  it('increments numeric copy suffixes sequentially when copies already exist', () => {
    expect(buildCopyName('Frontend', ['Frontend', 'Frontend (copy)'])).toBe(
      'Frontend (copy 2)',
    )
    expect(
      buildCopyName('Frontend', [
        'frontend',
        '  FRONTEND (COPY) ',
        'Frontend (copy 2)',
        'FRONTEND (COPY 3)',
      ]),
    ).toBe('Frontend (copy 4)')
  })

  it('fills the lowest available numeric suffix when there is a gap', () => {
    expect(
      buildCopyName('QA', ['QA', 'QA (copy)', 'QA (copy 3)']),
    ).toBe('QA (copy 2)')
  })

  it('works with non-array iterables like Set', () => {
    const existing = new Set(['Design', 'design (copy)'])
    expect(buildCopyName('Design', existing)).toBe('Design (copy 2)')
  })
})

describe('canChangeSessionNomineeGroup', () => {
  it('allows changing only when zero voters are registered', () => {
    expect(canChangeSessionNomineeGroup(0)).toBe(true)
    expect(canChangeSessionNomineeGroup(1)).toBe(false)
    expect(canChangeSessionNomineeGroup(42)).toBe(false)
    expect(canChangeSessionNomineeGroup(-1)).toBe(false)
  })
})

describe('canDeleteNomineeGroup', () => {
  it('allows deleting only when zero sessions reference the group', () => {
    expect(canDeleteNomineeGroup(0)).toBe(true)
    expect(canDeleteNomineeGroup(1)).toBe(false)
    expect(canDeleteNomineeGroup(5)).toBe(false)
    expect(canDeleteNomineeGroup(-1)).toBe(false)
  })
})

describe('planDivisionPeopleMerge', () => {
  it('inserts all people when target division is empty and preserves order', () => {
    const source = [
      { id: '1', name: 'Raka Pratama', roleTitle: 'Lead' },
      { id: '2', name: 'Nadia Kusuma', roleTitle: 'Engineer' },
    ]
    const result = planDivisionPeopleMerge(source, [])
    expect(result.toInsert).toEqual(source)
    expect(result.skippedCount).toBe(0)
  })

  it('handles empty source list', () => {
    const result = planDivisionPeopleMerge([], ['Raka Pratama'])
    expect(result.toInsert).toEqual([])
    expect(result.skippedCount).toBe(0)
  })

  it('skips people that already exist in target regardless of casing or whitespace', () => {
    const source = [
      { name: 'Raka Pratama', roleTitle: 'Senior' },
      { name: '  nadia kusuma ', roleTitle: 'Mid' },
      { name: 'Dimas Saputra', roleTitle: 'UI' },
    ]
    const existing = ['  raka pratama  ', 'NADIA KUSUMA']
    const result = planDivisionPeopleMerge(source, existing)
    expect(result.toInsert).toEqual([{ name: 'Dimas Saputra', roleTitle: 'UI' }])
    expect(result.skippedCount).toBe(2)
  })

  it('deduplicates duplicates within sourcePeople while keeping the first occurrence', () => {
    const source = [
      { id: 'first', name: 'Alya Rahma' },
      { id: 'dup-case', name: 'alya rahma' },
      { id: 'dup-space', name: '  Alya Rahma  ' },
      { id: 'unique', name: 'Bima Santoso' },
    ]
    const result = planDivisionPeopleMerge(source, new Set(['Kevin Gunawan']))
    expect(result.toInsert).toEqual([
      { id: 'first', name: 'Alya Rahma' },
      { id: 'unique', name: 'Bima Santoso' },
    ])
    expect(result.skippedCount).toBe(2)
  })

  it('skips blank or whitespace-only names in sourcePeople', () => {
    const source = [{ name: '' }, { name: '   ' }, { name: 'Valid Person' }]
    const result = planDivisionPeopleMerge(source, ['   '])
    expect(result.toInsert).toEqual([{ name: 'Valid Person' }])
    expect(result.skippedCount).toBe(2)
  })
})
