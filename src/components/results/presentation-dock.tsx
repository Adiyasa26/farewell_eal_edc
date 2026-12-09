import {
  ChevronDownIcon,
  ChevronUpIcon,
  EyeOffIcon,
  Maximize2Icon,
  Minimize2Icon,
  MonitorPlayIcon,
  MonitorXIcon,
  SparklesIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/**
 * Bottom-right presenter controls: `N / total` with ▲ / ▼. In big-screen mode
 * it adds Reveal / Hide next to the stepper and a full-screen toggle.
 */
export function PresentationDock({
  current,
  total,
  canGoPrev,
  canGoNext,
  onPrev,
  onNext,
  bigScreen,
  modeToggle,
}: {
  current: number
  total: number
  canGoPrev: boolean
  canGoNext: boolean
  onPrev: () => void
  onNext: () => void
  bigScreen?: {
    revealed: boolean
    onToggleReveal: () => void
    isFullscreen: boolean
    fullscreenSupported: boolean
    onToggleFullscreen: () => void
  }
  /** Lets an admin switch an `everyone` session into presenter mode. */
  modeToggle?: { enabled: boolean; onToggle: () => void }
}) {
  return (
    <div
      data-presentation-dock
      className="fixed right-4 bottom-4 z-30 flex max-w-[calc(100vw-2rem)] flex-wrap items-center justify-end gap-2 sm:right-6 sm:bottom-6"
    >
      {modeToggle && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="bg-background/90 shadow-sm backdrop-blur"
              aria-pressed={modeToggle.enabled}
              onClick={modeToggle.onToggle}
            >
              {modeToggle.enabled ? <MonitorXIcon data-icon="inline-start" /> : <MonitorPlayIcon data-icon="inline-start" />}
              <span className="hidden sm:inline">{modeToggle.enabled ? 'Exit Big Screen' : 'Big Screen Mode'}</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {modeToggle.enabled ? 'Show every winner at once' : 'Hide winners until you reveal them'}
          </TooltipContent>
        </Tooltip>
      )}

      {bigScreen?.fullscreenSupported && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="bg-background/90 shadow-sm backdrop-blur"
              aria-label={bigScreen.isFullscreen ? 'Exit full screen' : 'Enter full screen'}
              onClick={bigScreen.onToggleFullscreen}
            >
              {bigScreen.isFullscreen ? <Minimize2Icon /> : <Maximize2Icon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {bigScreen.isFullscreen ? 'Exit full screen' : 'Full screen'} <Kbd>F</Kbd>
          </TooltipContent>
        </Tooltip>
      )}

      <Badge variant="secondary" className="h-9 px-3 text-sm tabular-nums shadow-sm" aria-live="polite">
        {current} / {total}
      </Badge>

      {bigScreen &&
        (bigScreen.revealed ? (
          <Button
            variant="outline"
            className="bg-background/90 shadow-sm backdrop-blur"
            onClick={bigScreen.onToggleReveal}
          >
            <EyeOffIcon data-icon="inline-start" />
            Hide
          </Button>
        ) : (
          <Button className="shadow-sm" onClick={bigScreen.onToggleReveal}>
            <SparklesIcon data-icon="inline-start" />
            Reveal
            <Kbd className="ml-1 hidden bg-primary-foreground/20 text-primary-foreground sm:inline-flex">Space</Kbd>
          </Button>
        ))}

      <div className="flex overflow-hidden rounded-md shadow-sm">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              size="icon"
              className="rounded-none border-r border-primary-foreground/20"
              aria-label="Previous award"
              disabled={!canGoPrev}
              onClick={onPrev}
            >
              <ChevronUpIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Previous <Kbd>↑</Kbd>
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon" className="rounded-none" aria-label="Next award" disabled={!canGoNext} onClick={onNext}>
              <ChevronDownIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Next <Kbd>↓</Kbd>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
