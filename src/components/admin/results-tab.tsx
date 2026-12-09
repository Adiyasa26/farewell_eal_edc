import { Link } from '@tanstack/react-router'
import { CrownIcon, HourglassIcon, LockIcon, LockOpenIcon, MonitorPlayIcon, TvIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BreakdownTable } from '@/components/results/breakdown-table'
import { ResolutionBadge } from '@/components/results/resolution-badge'
import type { AdminDashboardData, AdminSession } from '@/lib/app-types'
import { pluralize } from '@/lib/format'
import { TiebreakPicker } from './tiebreak-picker'

/** Always-live tally for admins, even while public results are locked. */
export function ResultsTab({ data, session }: { data: AdminDashboardData; session: AdminSession }) {
  const { results, summary } = data
  const categoryById = new Map(data.sessionCategories.map((category) => [category.categoryId, category]))
  const isBigScreen = session.resultsAccessMode === 'big_screen'
  const hasResults = session.hasResults && summary.totalVotesCount > 0

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight">Live standings</h2>
          <p className="text-sm text-muted-foreground">{session.name}</p>
        </div>
        {hasResults ? (
          <Button asChild className="w-full sm:w-auto">
            <Link to="/results" search={{ session: session.id, present: true }}>
              <MonitorPlayIcon data-icon="inline-start" />
              Present on Big Screen
            </Link>
          </Button>
        ) : (
          <Button disabled className="w-full sm:w-auto">
            <MonitorPlayIcon data-icon="inline-start" />
            Present on Big Screen
          </Button>
        )}
      </div>

      {summary.pendingTiebreaksCount > 0 && (
        <Alert variant="destructive">
          <HourglassIcon />
          <AlertTitle>
            {summary.pendingTiebreaksCount === 1
              ? '1 category needs an admin tie-breaker'
              : `${summary.pendingTiebreaksCount} categories need an admin tie-breaker`}
          </AlertTitle>
          <AlertDescription>
            The finalists are tied on total votes and on cross-division votes. Pick a winner below, otherwise the results
            show “Pending Admin Decision”.
          </AlertDescription>
        </Alert>
      )}

      {!hasResults ? (
        <Alert>
          <LockIcon />
          <AlertTitle>No results yet — opening results is disabled</AlertTitle>
          <AlertDescription>
            No nominations have been submitted for this session yet. Results and big-screen presentation stay disabled —
            even for admins — until at least one ballot is submitted.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          {isBigScreen ? <TvIcon /> : session.isResultsOpen ? <LockOpenIcon /> : <LockIcon />}
          <AlertTitle>
            {isBigScreen
              ? 'Results are presented on the big screen only'
              : session.isResultsOpen
                ? 'Results are public'
                : 'Results are private'}
          </AlertTitle>
          <AlertDescription>
            {pluralize(summary.totalVotesCount, 'vote')} across{' '}
            {pluralize(summary.totalCategories, 'active category', 'active categories')}
            {' · '}
            {summary.resolvedCategoriesCount} resolved · {summary.pendingTiebreaksCount} pending ·{' '}
            {summary.noVotesCategoriesCount} without votes
          </AlertDescription>
        </Alert>
      )}

      {results.length === 0 && <p className="text-sm text-muted-foreground">No categories on this session’s ballot.</p>}

      {results.map((result) => {
        const needsDecision = result.tiedFinalists.length > 1
        const category = categoryById.get(result.categoryId)
        return (
          <Card
            key={result.categoryId}
            className={result.resolution === 'pending_admin_tiebreak' ? 'border-destructive/50' : undefined}
          >
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-col gap-2">
                <CardTitle className="flex min-w-0 items-start gap-2 leading-snug">
                  {result.categoryEmoji && (
                    <span aria-hidden className="shrink-0">
                      {result.categoryEmoji}
                    </span>
                  )}
                  <span className="min-w-0 break-words">{result.categoryTitle}</span>
                </CardTitle>
                <CardDescription className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="shrink-0">{pluralize(result.totalVotes, 'vote')}</span>
                  {result.winner && (
                    <Badge variant="secondary" className="max-w-full min-w-0">
                      <CrownIcon />
                      <span className="truncate">
                        {result.winner.personName} · {result.winner.divisionName}
                      </span>
                    </Badge>
                  )}
                </CardDescription>
              </div>
              <div className="shrink-0">
                <ResolutionBadge resolution={result.resolution} />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <BreakdownTable candidates={result.candidates} />
              {needsDecision && (
                <TiebreakPicker
                  key={`${category?.adminTiebreakWinnerPersonId ?? 'none'}:${category?.adminTiebreakDecidedAt ?? ''}`}
                  sessionId={session.id}
                  result={result}
                  category={category}
                />
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
