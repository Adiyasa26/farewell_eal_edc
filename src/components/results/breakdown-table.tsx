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

/** Full vote breakdown for one category. Candidates arrive pre-sorted from grading. */
export function BreakdownTable({ candidates }: { candidates: CandidateTally[] }) {
  if (candidates.length === 0) {
    return <p className="px-1 py-4 text-sm text-muted-foreground">No votes cast in this category yet.</p>
  }

  return (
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
                {candidate.isWinner && (
                  <Badge>
                    <CrownIcon />
                    Winner
                  </Badge>
                )}
                {!candidate.isWinner && candidate.isTiedFinalist && (
                  <Badge variant="outline">
                    <ScaleIcon />
                    Tied
                  </Badge>
                )}
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground">{candidate.divisionName}</TableCell>
            <TableCell className="text-right font-semibold tabular-nums">{candidate.totalVotes}</TableCell>
            <TableCell className="text-right tabular-nums">{candidate.crossDivisionVotes}</TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums">{candidate.sameDivisionVotes}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
