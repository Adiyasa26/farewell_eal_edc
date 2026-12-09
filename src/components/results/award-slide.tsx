import { Link } from '@tanstack/react-router'
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CircleDashedIcon,
  GavelIcon,
  ScaleIcon,
  TrophyIcon,
} from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Kbd } from '@/components/ui/kbd'
import { PersonAvatar } from '@/components/person-avatar'
import { pluralize } from '@/lib/format'
import type { CategoryResult } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { BreakdownTable } from './breakdown-table'
import { ResolutionBadge } from './resolution-badge'

/** One award on the Typeform-style results stage: `N →` title, then the winner. */
export function AwardSlide({
  result,
  number,
  eventName,
  revealed,
  showRevealHint,
  isAdmin,
  sessionId,
}: {
  result: CategoryResult
  number: number
  eventName: string
  revealed: boolean
  showRevealHint: boolean
  isAdmin: boolean
  sessionId: string
}) {
  return (
    <section className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-10 px-5 sm:gap-12 sm:px-8">
      <header className="flex min-w-0 gap-2 sm:gap-3">
        <div
          aria-hidden
          className="flex h-8 shrink-0 items-center gap-1 text-base font-medium text-primary tabular-nums sm:h-10"
        >
          {number}
          <ArrowRightIcon className="size-4" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="truncate text-xs font-medium tracking-wide text-muted-foreground uppercase">{eventName}</p>
          <h1 className="mt-1 text-2xl leading-snug font-semibold tracking-tight text-balance sm:text-4xl">
            {result.categoryTitle}
            {result.categoryEmoji && (
              <span className="ml-2 inline-block" aria-hidden>
                {result.categoryEmoji}
              </span>
            )}
          </h1>
          {result.categoryDescription && (
            <p className="mt-2 text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">
              {result.categoryDescription}
            </p>
          )}
        </div>
      </header>

      <div className="flex min-w-0 flex-col items-center">
        {!revealed ? (
          <RevealSuspense showHint={showRevealHint} />
        ) : result.winner ? (
          <WinnerCenterpiece result={result} winner={result.winner} />
        ) : result.resolution === 'pending_admin_tiebreak' ? (
          <TieCenterpiece result={result} isAdmin={isAdmin} sessionId={sessionId} />
        ) : (
          <div className="flex animate-in flex-col items-center gap-4 text-center duration-500 fade-in">
            <div className="flex size-20 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <CircleDashedIcon className="size-9" />
            </div>
            <p className="text-xl font-medium text-balance text-muted-foreground sm:text-2xl">
              No votes were cast in this category
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

function RevealSuspense({ showHint }: { showHint: boolean }) {
  return (
    <div className="flex animate-in flex-col items-center gap-6 text-center duration-500 fade-in">
      <div className="relative flex size-28 items-center justify-center rounded-full border-2 border-dashed border-primary/40 bg-primary/5 sm:size-36">
        <TrophyIcon className="size-12 animate-pulse text-primary sm:size-16" />
      </div>
      <p className="text-sm font-semibold tracking-[0.2em] text-primary uppercase">Ready to reveal</p>
      <div aria-hidden className="flex flex-col items-center gap-3">
        <div className="h-10 w-64 rounded-full bg-muted sm:h-16 sm:w-[28rem]" />
        <div className="h-4 w-40 rounded-full bg-muted/70 sm:w-56" />
      </div>
      <span className="sr-only">The winner is hidden until the presenter reveals it.</span>
      {showHint && (
        <p className="flex flex-wrap items-center justify-center gap-1.5 text-sm text-muted-foreground">
          Press <Kbd>Space</Kbd> or click <span className="font-medium text-foreground">Reveal</span>
        </p>
      )}
    </div>
  )
}

function WinnerCenterpiece({
  result,
  winner,
}: {
  result: CategoryResult
  winner: NonNullable<CategoryResult['winner']>
}) {
  return (
    <div className="flex w-full min-w-0 animate-in flex-col items-center gap-6 text-center duration-700 fade-in zoom-in-95">
      <div className="relative">
        <PersonAvatar
          name={winner.personName}
          avatarUrl={winner.personAvatarUrl}
          className="size-24 ring-4 ring-primary/20 sm:size-32 [&_[data-slot=avatar-fallback]]:text-3xl sm:[&_[data-slot=avatar-fallback]]:text-4xl"
        />
        <span className="absolute -right-1 -bottom-1 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-background">
          <TrophyIcon className="size-5" />
        </span>
      </div>

      <div className="flex max-w-full min-w-0 flex-col items-center gap-3">
        <p className="text-sm font-semibold tracking-[0.2em] text-primary uppercase">Winner</p>
        <h2 className="max-w-full text-center text-4xl font-bold tracking-tight text-balance break-words sm:text-6xl lg:text-7xl">
          {winner.personName}
        </h2>
        {winner.personRoleTitle && <p className="text-lg text-muted-foreground sm:text-xl">{winner.personRoleTitle}</p>}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge variant="secondary" className="max-w-full px-3 py-1 text-sm">
          <span className="truncate">{winner.divisionName}</span>
        </Badge>
        <ResolutionBadge resolution={result.resolution} />
      </div>

      <dl className="flex flex-wrap items-center justify-center gap-2">
        <VotePill label="Total votes" value={winner.totalVotes} emphasize />
        <VotePill label="Other divisions" value={winner.crossDivisionVotes} />
        <VotePill label="Same division" value={winner.sameDivisionVotes} />
      </dl>

      {result.resolution === 'admin_tiebreak' && result.adminTiebreakNote && (
        <p className="flex max-w-xl items-start gap-2 text-left text-muted-foreground italic">
          <GavelIcon className="mt-1 size-4 shrink-0 not-italic" />“{result.adminTiebreakNote}”
        </p>
      )}

      <BreakdownToggle result={result} />
    </div>
  )
}

function TieCenterpiece({ result, isAdmin, sessionId }: { result: CategoryResult; isAdmin: boolean; sessionId: string }) {
  return (
    <div className="flex w-full min-w-0 animate-in flex-col items-center gap-6 text-center duration-500 fade-in">
      <div className="flex size-20 items-center justify-center rounded-full bg-primary/10 text-primary">
        <ScaleIcon className="size-9" />
      </div>
      <div className="flex flex-col items-center gap-2">
        <h2 className="text-3xl font-bold tracking-tight text-balance sm:text-5xl">It&apos;s a tie!</h2>
        <p className="max-w-lg text-lg text-balance text-muted-foreground">
          These finalists are tied on total and cross-division votes. The organizers will pick the winner.
        </p>
      </div>
      <ul className="flex flex-wrap justify-center gap-4">
        {result.tiedFinalists.map((finalist) => (
          <li key={finalist.personId} className="flex w-36 min-w-0 flex-col items-center gap-2">
            <PersonAvatar name={finalist.personName} avatarUrl={finalist.personAvatarUrl} className="size-16" />
            <span className="max-w-full truncate font-semibold">{finalist.personName}</span>
            <span className="max-w-full truncate text-xs text-muted-foreground">{finalist.divisionName}</span>
          </li>
        ))}
      </ul>
      <ResolutionBadge resolution={result.resolution} />
      {isAdmin && (
        <Button asChild variant="outline">
          <Link to="/admin/sessions/$sessionId/results" params={{ sessionId }}>
            <GavelIcon data-icon="inline-start" />
            Resolve in Admin
          </Link>
        </Button>
      )}
      <BreakdownToggle result={result} />
    </div>
  )
}

function VotePill({ label, value, emphasize }: { label: string; value: number; emphasize?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-baseline gap-1.5 rounded-full border px-4 py-1.5 text-sm',
        emphasize && 'border-primary/40 bg-primary/10',
      )}
    >
      <dt className="order-2 text-muted-foreground">{label}</dt>
      <dd className="order-1 text-base font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

/** Collapsed by default so the stage stays clean on TVs and projectors. */
function BreakdownToggle({ result }: { result: CategoryResult }) {
  const [open, setOpen] = useState(false)
  if (result.candidates.length === 0) return null

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex w-full max-w-2xl min-w-0 flex-col items-center">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm">
          View vote breakdown · {pluralize(result.totalVotes, 'vote')}
          <ChevronDownIcon data-icon="inline-end" className={cn('transition-transform', open && 'rotate-180')} />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="w-full min-w-0 pt-3 text-left">
        <BreakdownTable candidates={result.candidates} />
      </CollapsibleContent>
    </Collapsible>
  )
}
