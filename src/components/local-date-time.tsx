import { useHydrated } from '@tanstack/react-router'
import { formatDateTime } from '@/lib/format'

/**
 * Formats a timestamp in the viewer's locale and time zone. The server does not
 * know either, so the text renders only after hydration to avoid a mismatch.
 */
export function LocalDateTime({
  value,
  options,
  className,
}: {
  value: string | Date
  options?: Intl.DateTimeFormatOptions
  className?: string
}) {
  const hydrated = useHydrated()
  const iso = value instanceof Date ? value.toISOString() : value

  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {hydrated ? formatDateTime(value, options) : '\u00a0'}
    </time>
  )
}
