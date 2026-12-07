import { CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { cn } from '@/lib/utils'

/**
 * A Typeform-style lettered single-choice option, composed from shadcn
 * Button + Kbd. Rendered with role="radio" inside a ChoiceList radiogroup.
 */
export function ChoiceOption({
  letter,
  label,
  description,
  leading,
  trailing,
  selected = false,
  disabled = false,
  onSelect,
}: {
  letter: string
  label: ReactNode
  description?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
  selected?: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  return (
    <Button
      type="button"
      role="radio"
      aria-checked={selected}
      variant="outline"
      disabled={disabled}
      data-choice-option=""
      data-selected={selected}
      onClick={onSelect}
      className={cn(
        'group/choice h-auto min-h-12 w-full justify-start gap-3 px-3 py-2.5 text-left text-base font-normal whitespace-normal',
        'border-primary/25 bg-accent/40 hover:border-primary/50 hover:bg-accent dark:border-primary/20 dark:bg-accent/30 dark:hover:bg-accent/60',
        'data-[selected=true]:border-primary data-[selected=true]:bg-accent data-[selected=true]:ring-1 data-[selected=true]:ring-primary',
        'disabled:border-border disabled:bg-transparent',
      )}
    >
      <Kbd
        className={cn(
          'h-6 min-w-6 border border-primary/40 bg-background font-semibold text-primary',
          'group-data-[selected=true]/choice:border-primary group-data-[selected=true]/choice:bg-primary group-data-[selected=true]/choice:text-primary-foreground',
        )}
      >
        {letter}
      </Kbd>
      {leading}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium text-foreground">{label}</span>
        {description && <span className="truncate text-sm text-muted-foreground">{description}</span>}
      </span>
      {trailing}
      <CheckIcon
        aria-hidden
        className={cn('text-primary transition-opacity', selected ? 'opacity-100' : 'opacity-0')}
      />
    </Button>
  )
}

export function ChoiceList({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('flex w-full max-w-md flex-col gap-2', className)}>
      {children}
    </div>
  )
}
