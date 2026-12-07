import { ArrowRightIcon, CheckIcon, CornerDownLeftIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'

/** Centered single-question layout with the `N →` prefix from Typeform. */
export function QuestionLayout({
  number,
  title,
  emoji,
  description,
  helper,
  children,
  footer,
  className,
}: {
  number: number | string
  title: ReactNode
  emoji?: string | null
  description?: ReactNode
  helper?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  className?: string
}) {
  return (
    <section className={cn('mx-auto flex w-full max-w-2xl gap-2 px-5 sm:gap-3 sm:px-8', className)}>
      <div
        aria-hidden
        className="flex h-8 shrink-0 items-center gap-1 text-sm font-medium text-primary tabular-nums sm:h-9"
      >
        {number}
        <ArrowRightIcon className="size-3.5" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <h1 className="text-2xl leading-snug font-medium tracking-tight text-balance text-foreground sm:text-3xl">
          {title}
          {emoji && (
            <span className="ml-2 inline-block" aria-hidden>
              {emoji}
            </span>
          )}
        </h1>
        {description && (
          <p className="mt-2 text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">{description}</p>
        )}
        {helper && <p className="mt-8 text-sm font-medium text-primary">{helper}</p>}
        {children && <div className="mt-4 flex flex-col gap-4">{children}</div>}
        {footer && <div className="mt-6">{footer}</div>}
      </div>
    </section>
  )
}

/** The prominent `OK ✓` button with the `press Enter ↵` hint. */
export function ConfirmBar({
  label = 'OK',
  disabled,
  pending,
  onConfirm,
  hint = true,
}: {
  label?: string
  disabled?: boolean
  pending?: boolean
  onConfirm: () => void
  hint?: boolean
}) {
  return (
    <div className="flex items-center gap-3">
      <Button
        size="lg"
        className="px-5 text-base font-semibold shadow-sm"
        disabled={disabled || pending}
        onClick={onConfirm}
      >
        {label}
        {pending ? <Spinner data-icon="inline-end" /> : <CheckIcon data-icon="inline-end" />}
      </Button>
      {hint && !disabled && (
        <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
          press <span className="font-semibold text-foreground">Enter</span>
          <CornerDownLeftIcon className="size-3" />
        </span>
      )}
    </div>
  )
}
