import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, CircleCheckBigIcon, LockIcon, LockOpenIcon } from 'lucide-react'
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
import { LocalDateTime } from '@/components/local-date-time'
import { PersonAvatar } from '@/components/person-avatar'
import type { SubmittedNomination } from '@/lib/app-types'

/** Locked-in ballot receipt shown after (and on every visit following) submission. */
export function SubmissionReceipt({
  eventName,
  submittedAt,
  nominations,
  voterDivisionName,
  isResultsOpen,
  hasResults,
}: {
  eventName: string
  submittedAt: string | null
  nominations: SubmittedNomination[]
  voterDivisionName: string
  isResultsOpen: boolean
  hasResults: boolean
}) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-12 sm:py-16">
      <Card className="animate-in duration-500 fade-in slide-in-from-bottom-4">
        <CardHeader className="items-center text-center">
          <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <CircleCheckBigIcon className="size-7" />
          </div>
          <CardTitle className="text-2xl tracking-tight">Your ballot is in</CardTitle>
          <CardDescription className="text-base text-balance">
            Thanks for celebrating your colleagues at {eventName}. Your picks are locked in.
          </CardDescription>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
            <Badge variant="outline">Voting as {voterDivisionName}</Badge>
            {submittedAt && (
              <span>
                Submitted <LocalDateTime value={submittedAt} options={{ dateStyle: 'medium', timeStyle: 'short' }} />
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-0">
          <Separator />
          <ul>
            {nominations.map((nomination, index) => (
              <li key={nomination.categoryId}>
                {index > 0 && <Separator />}
                <div className="flex flex-col gap-2 px-6 py-4">
                  <span className="text-sm font-medium text-muted-foreground">
                    {nomination.categoryEmoji && <span aria-hidden>{nomination.categoryEmoji} </span>}
                    {nomination.categoryTitle}
                  </span>
                  <div className="flex min-w-0 items-center gap-3">
                    <PersonAvatar name={nomination.nomineeName} avatarUrl={nomination.nomineeAvatarUrl} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{nomination.nomineeName}</span>
                      {nomination.nomineeRoleTitle && (
                        <span className="truncate text-sm text-muted-foreground">{nomination.nomineeRoleTitle}</span>
                      )}
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {nomination.nomineeDivisionName}
                    </Badge>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Separator />
        </CardContent>
        <CardFooter className="flex-col gap-3">
          {hasResults ? (
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link to="/results">
                {isResultsOpen ? <LockOpenIcon data-icon="inline-start" /> : <LockIcon data-icon="inline-start" />}
                {isResultsOpen ? 'See the winners' : 'See when results open'}
                <ArrowRightIcon data-icon="inline-end" />
              </Link>
            </Button>
          ) : (
            <Button size="lg" className="w-full sm:w-auto" disabled>
              <LockIcon data-icon="inline-start" />
              No results yet
            </Button>
          )}
          {!hasResults && (
            <p className="text-center text-xs text-muted-foreground">
              Results stay disabled — even for admins — until active award categories have votes.
            </p>
          )}
          <p className="text-center text-xs text-muted-foreground">Ballots are one-time and cannot be resubmitted.</p>
        </CardFooter>
      </Card>
    </div>
  )
}
