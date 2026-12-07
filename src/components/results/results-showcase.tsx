import { ChevronDownIcon, PartyPopperIcon, TrophyIcon } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { PersonAvatar } from '@/components/person-avatar'
import { pluralize } from '@/lib/format'
import type { CategoryResult } from '@/lib/grading'
import { cn } from '@/lib/utils'
import { BreakdownTable } from './breakdown-table'
import { ResolutionBadge } from './resolution-badge'

export function ResultsShowcase({
  eventName,
  eventSubtitle,
  totalSubmissions,
  results,
}: {
  eventName: string
  eventSubtitle: string
  totalSubmissions: number
  results: CategoryResult[]
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex animate-in flex-col items-center gap-3 text-center duration-500 fade-in slide-in-from-bottom-4">
        <Badge variant="secondary" className="gap-1.5">
          <PartyPopperIcon />
          Results are in
        </Badge>
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{eventName}</h1>
        <p className="max-w-xl text-lg text-balance text-muted-foreground">{eventSubtitle}</p>
        <p className="text-sm text-muted-foreground">
          {pluralize(totalSubmissions, 'ballot')} · {pluralize(results.length, 'award')}
        </p>
      </header>

      {results.length === 0 ? (
        <p className="text-center text-muted-foreground">No award categories are active.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {results.map((result, index) => (
            <WinnerCard key={result.categoryId} result={result} index={index} />
          ))}
        </div>
      )}
    </div>
  )
}

function WinnerCard({ result, index }: { result: CategoryResult; index: number }) {
  const [open, setOpen] = useState(false)
  const winner = result.winner

  return (
    <Card
      className="animate-in fill-mode-both duration-500 fade-in slide-in-from-bottom-4"
      style={{ animationDelay: `${Math.min(index, 8) * 70}ms` }}
    >
      <CardHeader>
        <CardDescription className="flex items-center gap-1.5 font-medium">
          {result.categoryEmoji && <span aria-hidden>{result.categoryEmoji}</span>}
          Award {index + 1}
        </CardDescription>
        <CardTitle className="text-xl tracking-tight">{result.categoryTitle}</CardTitle>
        <CardAction>
          <ResolutionBadge resolution={result.resolution} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        {winner ? (
          <div className="flex items-center gap-4 rounded-lg bg-accent/60 p-4">
            <div className="relative">
              <PersonAvatar name={winner.personName} avatarUrl={winner.personAvatarUrl} className="size-16" />
              <span className="absolute -right-1 -bottom-1 flex size-7 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                <TrophyIcon className="size-3.5" />
              </span>
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="truncate text-lg font-semibold">{winner.personName}</span>
              {winner.personRoleTitle && (
                <span className="truncate text-sm text-muted-foreground">{winner.personRoleTitle}</span>
              )}
              <Badge variant="secondary">{winner.divisionName}</Badge>
            </div>
          </div>
        ) : result.resolution === 'pending_admin_tiebreak' ? (
          <div className="flex flex-col gap-2 rounded-lg border border-dashed p-4">
            <span className="font-medium">It&apos;s a tie. The organizers will pick the winner.</span>
            <span className="text-sm text-muted-foreground">
              Finalists: {result.tiedFinalists.map((finalist) => finalist.personName).join(', ')}
            </span>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            No votes were cast in this category.
          </div>
        )}

        {winner && (
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Total votes" value={winner.totalVotes} />
            <Stat label="Other divisions" value={winner.crossDivisionVotes} />
            <Stat label="Same division" value={winner.sameDivisionVotes} />
          </dl>
        )}

        {result.resolution === 'admin_tiebreak' && result.adminTiebreakNote && (
          <p className="text-sm text-muted-foreground italic">“{result.adminTiebreakNote}”</p>
        )}
      </CardContent>
      {result.candidates.length > 0 && (
        <CardFooter className="flex-col items-stretch">
          <Collapsible open={open} onOpenChange={setOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="w-full justify-between">
                Full breakdown · {pluralize(result.totalVotes, 'vote')}
                <ChevronDownIcon
                  data-icon="inline-end"
                  className={cn('transition-transform', open && 'rotate-180')}
                />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2">
              <BreakdownTable candidates={result.candidates} />
            </CollapsibleContent>
          </Collapsible>
        </CardFooter>
      )}
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border px-2 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
