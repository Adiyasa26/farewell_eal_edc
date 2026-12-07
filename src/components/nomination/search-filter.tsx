import { SearchIcon, XIcon } from 'lucide-react'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { cn } from '@/lib/utils'

/**
 * Instant filter for long option lists. Enter picks the only remaining match;
 * Escape clears the query and hands keyboard shortcuts back to the page.
 */
export function SearchFilter({
  value,
  onChange,
  placeholder,
  resultCount,
  onPickSingle,
  className,
}: {
  value: string
  onChange: (value: string) => void
  placeholder: string
  resultCount: number
  onPickSingle?: () => void
  className?: string
}) {
  return (
    <InputGroup className={cn('max-w-md bg-card', className)}>
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && resultCount === 1 && onPickSingle) {
            event.preventDefault()
            onPickSingle()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            onChange('')
            event.currentTarget.blur()
          }
        }}
      />
      {value && (
        <InputGroupAddon align="inline-end">
          <InputGroupText className="tabular-nums">{resultCount}</InputGroupText>
          <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => onChange('')}>
            <XIcon />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}

export function matchesQuery(query: string, ...fields: Array<string | null | undefined>): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return fields.some((field) => field?.toLowerCase().includes(needle))
}
