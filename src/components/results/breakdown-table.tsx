import { CrownIcon, ScaleIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PersonAvatar } from '@/components/person-avatar'
import type { CandidateTally } from '@/lib/grading'
import { cn } from '@/lib/utils'

function StatusBadge({ candidate }: { candidate: CandidateTally }) {
  if (candidate.isWinner) {
    return (
      <Badge>
        <CrownIcon />
        Winner
      </Badge>
    )
  }
  if (candidate.isTiedFinalist) {
    return (
      <Badge variant="outline">
        <ScaleIcon />
        Tied
      </Badge>
    )
  }
  return null
}

/**
 * Full vote breakdown for one category. Candidates arrive pre-sorted from
 * grading. Phones get a stacked list; wider screens get the table.
 */
export function BreakdownTable({ candidates, className }: { candidates: CandidateTally[]; className?: string }) {
  if (candidates.length === 0) {
    return <p className="px-1 py-4 text-sm text-muted-foreground">No votes cast in this category yet.</p>
  }

  return (
    <div className={cn('w-full min-w-0', className)}>
      <ul className="flex flex-col gap-2 sm:hidden">
        {candidates.map((candidate) => (
          <li
            key={candidate.personId}
            className={cn(
              'flex min-w-0 flex-col gap-3 rounded-lg border p-3',
              candidate.isWinner && 'border-primary/40 bg-accent/50',
            )}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <PersonAvatar name={candidate.personName} avatarUrl={candidate.personAvatarUrl} size="sm" />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{candidate.personName}</span>
                <span className="truncate text-xs text-muted-foreground">{candidate.divisionName}</span>
              </div>
              <StatusBadge candidate={candidate} />
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <MiniStat label="Total" value={candidate.totalVotes} emphasize />
              <MiniStat label="Other div" value={candidate.crossDivisionVotes} />
              <MiniStat label="Same div" value={candidate.sameDivisionVotes} />
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden w-full min-w-0 overflow-x-auto sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nominee</TableHead>
              <TableHead>Division</TableHead>
              <TableHead className="text-right">Total Votes</TableHead>
              <TableHead className="text-right">Other Divisions</TableHead>
              <TableHead className="text-right">Same Division</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {candidates.map((candidate) => (
              <TableRow key={candidate.personId} data-state={candidate.isWinner ? 'selected' : undefined}>
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <PersonAvatar name={candidate.personName} avatarUrl={candidate.personAvatarUrl} size="sm" />
                    <span className="font-medium">{candidate.personName}</span>
                    <StatusBadge candidate={candidate} />
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{candidate.divisionName}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{candidate.totalVotes}</TableCell>
                <TableCell className="text-right tabular-nums">{candidate.crossDivisionVotes}</TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {candidate.sameDivisionVotes}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function MiniStat({ label, value, emphasize }: { label: string; value: number; emphasize?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-md bg-muted/60 px-1.5 py-1.5">
      <dt className="truncate text-[11px] text-muted-foreground">{label}</dt>
      <dd className={cn('text-base tabular-nums', emphasize ? 'font-semibold' : 'font-medium')}>{value}</dd>
    </div>
  )
}
