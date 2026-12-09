import { Link, useRouter } from '@tanstack/react-router'
import { CalendarClockIcon, LockIcon, MonitorPlayIcon, RefreshCwIcon, ShieldCheckIcon, UsersIcon } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'
import { LocalDateTime } from '@/components/local-date-time'
import { invalidateBootstrapCache } from '@/lib/bootstrap-cache'
import { pluralize } from '@/lib/format'
import { Countdown } from './countdown'

export function ResultsLocked({
  sessionId,
  eventName,
  eventSubtitle,
  resultsRevealAt,
  totalSubmissions,
  totalCategories,
  isAdmin,
}: {
  sessionId: string
  eventName: string
  eventSubtitle: string
  resultsRevealAt: string | null
  totalSubmissions: number
  totalCategories: number
  isAdmin: boolean
}) {
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)
  const [revealPassed, setRevealPassed] = useState(false)

  async function refresh() {
    setRefreshing(true)
    try {
      invalidateBootstrapCache()
      await router.invalidate()
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] w-full max-w-2xl items-center px-4 py-12">
      <Card className="w-full animate-in duration-500 fade-in slide-in-from-bottom-4">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <LockIcon className="size-6" />
          </div>
          <Badge variant="outline" className="mx-auto">
            Results locked
          </Badge>
          <CardTitle className="mt-2 text-2xl tracking-tight sm:text-3xl">{eventName}</CardTitle>
          <CardDescription className="text-base text-balance">{eventSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-6 text-center">
          {resultsRevealAt ? (
            <>
              <Countdown
                target={resultsRevealAt}
                onComplete={() => {
                  setRevealPassed(true)
                  void refresh()
                }}
              />
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <CalendarClockIcon className="size-4" />
                <span>
                  Winners revealed <LocalDateTime value={resultsRevealAt} />
                </span>
              </p>
              {revealPassed && !refreshing && (
                <Button variant="outline" onClick={refresh}>
                  <RefreshCwIcon data-icon="inline-start" />
                  Show results
                </Button>
              )}
              {refreshing && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner /> Revealing the winners…
                </p>
              )}
            </>
          ) : (
            <p className="max-w-sm text-muted-foreground text-balance">
              The winners will be announced soon. Check back after the organizers open the results.
            </p>
          )}
          <Separator />
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-2">
              <UsersIcon className="size-4" />
              {pluralize(totalSubmissions, 'ballot')} submitted
            </span>
            <span>{pluralize(totalCategories, 'award category', 'award categories')}</span>
          </div>
        </CardContent>
        <CardFooter className="flex-wrap justify-center gap-2">
          <Button asChild variant="outline">
            <Link to="/">Back to my ballot</Link>
          </Button>
          {isAdmin && (
            <>
              <Button asChild variant="secondary">
                <Link to="/results" search={{ session: sessionId, present: true }}>
                  <MonitorPlayIcon data-icon="inline-start" />
                  Preview presentation
                </Link>
              </Button>
              <Button asChild>
                <Link to="/admin/sessions/$sessionId" params={{ sessionId }}>
                  <ShieldCheckIcon data-icon="inline-start" />
                  Manage reveal
                </Link>
              </Button>
            </>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}
