import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** Bottom-right ▲ / ▼ stepper with an `N / total` counter. */
export function StepNavigator({
  current,
  total,
  canGoPrev,
  canGoNext,
  onPrev,
  onNext,
}: {
  current: number
  total: number
  canGoPrev: boolean
  canGoNext: boolean
  onPrev: () => void
  onNext: () => void
}) {
  return (
    <div className="fixed right-4 bottom-4 z-30 flex items-center gap-2 sm:right-6 sm:bottom-6">
      <Badge variant="secondary" className="tabular-nums shadow-sm" aria-live="polite">
        {current} / {total}
      </Badge>
      <div className="flex overflow-hidden rounded-md shadow-sm">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              className="rounded-none border-r border-primary-foreground/20"
              aria-label="Previous question"
              disabled={!canGoPrev}
              onClick={onPrev}
            >
              <ChevronUpIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Previous (↑)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon" className="rounded-none" aria-label="Next question" disabled={!canGoNext} onClick={onNext}>
              <ChevronDownIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Next (↓)</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
