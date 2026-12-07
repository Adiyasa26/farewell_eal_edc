import { CircleDashedIcon, GavelIcon, HourglassIcon, NetworkIcon, TrophyIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { CategoryResolution } from '@/lib/grading'

const RESOLUTION_META: Record<
  CategoryResolution,
  {
    label: string
    explanation: string
    icon: typeof TrophyIcon
    variant: 'default' | 'secondary' | 'outline' | 'destructive'
  }
> = {
  most_votes: {
    label: 'Most Votes',
    explanation: 'Won outright with the highest number of votes.',
    icon: TrophyIcon,
    variant: 'default',
  },
  cross_division_tiebreak: {
    label: 'Cross-Division Tie-Breaker',
    explanation: 'Tied on total votes; won with more votes from other divisions.',
    icon: NetworkIcon,
    variant: 'secondary',
  },
  admin_tiebreak: {
    label: 'Admin Tie-Breaker',
    explanation: 'Tied on total and cross-division votes; the organizers picked the winner.',
    icon: GavelIcon,
    variant: 'secondary',
  },
  pending_admin_tiebreak: {
    label: 'Pending Admin Decision',
    explanation: 'Still tied on total and cross-division votes. Waiting for the organizers to decide.',
    icon: HourglassIcon,
    variant: 'outline',
  },
  no_votes: {
    label: 'No Votes',
    explanation: 'No one has been nominated in this category.',
    icon: CircleDashedIcon,
    variant: 'outline',
  },
}

export function getResolutionLabel(resolution: CategoryResolution): string {
  return RESOLUTION_META[resolution].label
}

export function ResolutionBadge({ resolution }: { resolution: CategoryResolution }) {
  const meta = RESOLUTION_META[resolution]
  const Icon = meta.icon
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge variant={meta.variant} tabIndex={0}>
          <Icon />
          {meta.label}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{meta.explanation}</TooltipContent>
    </Tooltip>
  )
}
