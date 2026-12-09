import type { ReactNode } from 'react'
import { CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

/**
 * Card header whose action buttons wrap below the title on phones instead of
 * squeezing it (or overflowing the card) like a fixed `CardAction` column.
 */
export function PanelHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <CardHeader className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', className)}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <CardTitle className="min-w-0 leading-snug">{title}</CardTitle>
        {description && <CardDescription className="min-w-0">{description}</CardDescription>}
      </div>
      {actions && <div className="flex max-w-full flex-wrap gap-2 sm:shrink-0 sm:justify-end">{actions}</div>}
    </CardHeader>
  )
}
