import { CrownIcon, HourglassIcon, LockIcon, LockOpenIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { BreakdownTable } from '@/components/results/breakdown-table'
import { ResolutionBadge } from '@/components/results/resolution-badge'
import type { AdminDashboardData } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { TiebreakPicker } from './tiebreak-picker'

/** Always-live tally for admins, even while public results are locked. */
export function ResultsTab({ data }: { data: AdminDashboardData }) {
  const { results, summary } = data
  const categoryById = new Map(data.categories.map((category) => [category.id, category]))

  return (
    <div className="flex flex-col gap-6">
      {summary.pendingTiebreaksCount > 0 && (
        <Alert variant="destructive">
          <HourglassIcon />
          <AlertTitle>
            {summary.pendingTiebreaksCount === 1
              ? '1 category needs an admin tie-breaker'
              : `${summary.pendingTiebreaksCount} categories need an admin tie-breaker`}
          </AlertTitle>
          <AlertDescription>
            The finalists are tied on total votes and on cross-division votes. Pick a winner below, otherwise the public
            results show “Pending Admin Decision”.
          </AlertDescription>
        </Alert>
      )}

      <Alert>
        {data.settings.isResultsOpen ? <LockOpenIcon /> : <LockIcon />}
        <AlertTitle>{data.settings.isResultsOpen ? 'Results are public' : 'Results are private'}</AlertTitle>
        <AlertDescription>
          {pluralize(summary.totalVotesCount, 'vote')} across {pluralize(summary.totalCategories, 'active category', 'active categories')}
          {' · '}
          {summary.resolvedCategoriesCount} resolved · {summary.pendingTiebreaksCount} pending ·{' '}
          {summary.noVotesCategoriesCount} without votes
        </AlertDescription>
      </Alert>

      {results.length === 0 && (
        <p className="text-sm text-muted-foreground">No active categories to tally.</p>
      )}

      {results.map((result) => {
        const needsDecision = result.tiedFinalists.length > 1
        return (
          <Card key={result.categoryId} className={result.resolution === 'pending_admin_tiebreak' ? 'border-destructive/50' : undefined}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {result.categoryEmoji && <span aria-hidden>{result.categoryEmoji}</span>}
                {result.categoryTitle}
              </CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-2">
                {pluralize(result.totalVotes, 'vote')}
                {result.winner && (
                  <Badge variant="secondary">
                    <CrownIcon />
                    {result.winner.personName} · {result.winner.divisionName}
                  </Badge>
                )}
              </CardDescription>
              <CardAction>
                <ResolutionBadge resolution={result.resolution} />
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <BreakdownTable candidates={result.candidates} />
              {needsDecision && (
                <TiebreakPicker
                  key={`${categoryById.get(result.categoryId)?.adminTiebreakWinnerPersonId ?? 'none'}:${categoryById.get(result.categoryId)?.adminTiebreakDecidedAt ?? ''}`}
                  result={result}
                  category={categoryById.get(result.categoryId)}
                />
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
