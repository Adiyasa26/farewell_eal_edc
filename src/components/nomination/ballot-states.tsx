import { Link } from '@tanstack/react-router'
import { AwardIcon, CalendarClockIcon, LockIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'

function CenteredState({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">{children}</div>
  )
}

export function VotingClosedState({ isAdmin, hasResults }: { isAdmin: boolean; hasResults: boolean }) {
  return (
    <CenteredState>
      <Empty className="max-w-md animate-in border duration-500 fade-in">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <LockIcon />
          </EmptyMedia>
          <EmptyTitle>Voting is closed</EmptyTitle>
          <EmptyDescription>
            {hasResults
              ? 'Nominations are not being accepted right now. Results will be shared once the organizers reveal them.'
              : 'Nominations are not being accepted right now. No ballots were submitted yet, so results remain disabled — even for admins.'}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex flex-wrap justify-center gap-2">
            {hasResults ? (
              <Button asChild>
                <Link to="/results">Go to results</Link>
              </Button>
            ) : (
              <Button disabled>
                <LockIcon data-icon="inline-start" />
                No results yet
              </Button>
            )}
            {isAdmin && (
              <Button asChild variant="outline">
                <Link to="/admin">Open Admin</Link>
              </Button>
            )}
          </div>
        </EmptyContent>
      </Empty>
    </CenteredState>
  )
}

export function NoCategoriesState({ isAdmin }: { isAdmin: boolean }) {
  return (
    <CenteredState>
      <Empty className="max-w-md animate-in border duration-500 fade-in">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <AwardIcon />
          </EmptyMedia>
          <EmptyTitle>No award categories yet</EmptyTitle>
          <EmptyDescription>
            {isAdmin
              ? 'Add at least one active category so colleagues can start nominating.'
              : 'The organizers are still preparing the awards. Check back soon.'}
          </EmptyDescription>
        </EmptyHeader>
        {isAdmin && (
          <EmptyContent>
            <Button asChild>
              <Link to="/admin">Set up categories</Link>
            </Button>
          </EmptyContent>
        )}
      </Empty>
    </CenteredState>
  )
}

/** No session is live: every session is deactivated (or none exists yet). */
export function NoSessionState({ isAdmin }: { isAdmin: boolean }) {
  return (
    <CenteredState>
      <Empty className="max-w-md animate-in border duration-500 fade-in">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarClockIcon />
          </EmptyMedia>
          <EmptyTitle>No awards session is live</EmptyTitle>
          <EmptyDescription>
            {isAdmin
              ? 'Every session is deactivated, so voters see this page. Activate a session in Admin to open the ballot.'
              : 'The organizers have not opened an awards session yet. Check back soon.'}
          </EmptyDescription>
        </EmptyHeader>
        {isAdmin && (
          <EmptyContent>
            <Button asChild>
              <Link to="/admin">Manage sessions</Link>
            </Button>
          </EmptyContent>
        )}
      </Empty>
    </CenteredState>
  )
}

export function BallotSkeleton() {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] w-full max-w-2xl flex-col justify-center gap-4 px-8 py-16">
      <Skeleton className="h-9 w-3/4" />
      <Skeleton className="h-6 w-1/2" />
      <div className="mt-6 flex max-w-md flex-col gap-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
      <Skeleton className="mt-4 h-10 w-24" />
    </div>
  )
}
