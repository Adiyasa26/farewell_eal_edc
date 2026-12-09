import { Link } from '@tanstack/react-router'
import { AwardIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Progress } from '@/components/ui/progress'
import type { CategoryResult } from '@/lib/grading'
import { clampSlideIndex, toggleRevealed, type PresentationMode } from '@/lib/session-access'
import { cn } from '@/lib/utils'
import { AwardSlide } from './award-slide'
import { PresentationDock } from './presentation-dock'
import { useFullscreen, usePresentationDocument, usePresentationKeys } from './use-presentation'

/**
 * Typeform-style, one-award-per-slide results. In big-screen mode every award
 * starts hidden until the presenter reveals it.
 */
export function ResultsShowcase({
  sessionId,
  eventName,
  results,
  isAdmin,
  presentationMode,
}: {
  sessionId: string
  eventName: string
  results: CategoryResult[]
  isAdmin: boolean
  presentationMode: PresentationMode
}) {
  usePresentationDocument()
  const total = results.length
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [presenterToggle, setPresenterToggle] = useState(false)
  const [revealed, setRevealed] = useState<Set<string>>(() => new Set())
  const fullscreen = useFullscreen()

  const isBigScreen = presentationMode === 'big_screen' || (isAdmin && presenterToggle)
  const currentIndex = clampSlideIndex(index, total)
  const current = results[currentIndex] ?? null
  const isRevealed = !isBigScreen || (current !== null && revealed.has(current.categoryId))

  function go(offset: -1 | 1) {
    const next = clampSlideIndex(currentIndex + offset, total)
    if (next === currentIndex) return
    setDirection(offset)
    setIndex(next)
  }

  function toggleReveal() {
    if (!current) return
    setRevealed((previous) => toggleRevealed(previous, current.categoryId))
  }

  usePresentationKeys({
    onPrev: () => go(-1),
    onNext: () => go(1),
    onToggleReveal: isBigScreen ? toggleReveal : undefined,
    onToggleFullscreen: isBigScreen && fullscreen.isSupported ? () => void fullscreen.toggle() : undefined,
  })

  if (!current) {
    return (
      <div className="flex min-h-[calc(100svh-3.5rem)] items-center justify-center px-4 py-12">
        <Empty className="max-w-md border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <AwardIcon />
            </EmptyMedia>
            <EmptyTitle>No awards to show</EmptyTitle>
            <EmptyDescription>This session has no award categories on its ballot.</EmptyDescription>
          </EmptyHeader>
          {isAdmin && (
            <EmptyContent>
              <Button asChild>
                <Link to="/admin/sessions/$sessionId/categories" params={{ sessionId }}>
                  Set up categories
                </Link>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      </div>
    )
  }

  return (
    <div className="relative">
      <div className={cn('sticky z-30', fullscreen.isFullscreen ? 'top-0' : 'top-14')}>
        <Progress
          value={((currentIndex + 1) / total) * 100}
          className="h-1 rounded-none bg-primary/15"
          aria-label={`Award ${currentIndex + 1} of ${total}`}
        />
      </div>

      <div
        className={cn(
          'flex items-center pt-10 pb-32 sm:pt-14',
          fullscreen.isFullscreen ? 'min-h-svh' : 'min-h-[calc(100svh-3.75rem)]',
        )}
      >
        <div
          key={current.categoryId}
          className={cn(
            'w-full animate-in duration-500 fade-in',
            direction === 1 ? 'slide-in-from-bottom-8' : 'slide-in-from-top-8',
          )}
        >
          <AwardSlide
            result={current}
            number={currentIndex + 1}
            eventName={eventName}
            revealed={isRevealed}
            showRevealHint={isBigScreen}
            isAdmin={isAdmin}
            sessionId={sessionId}
          />
        </div>
      </div>

      <PresentationDock
        current={currentIndex + 1}
        total={total}
        canGoPrev={currentIndex > 0}
        canGoNext={currentIndex < total - 1}
        onPrev={() => go(-1)}
        onNext={() => go(1)}
        bigScreen={
          isBigScreen
            ? {
                revealed: isRevealed,
                onToggleReveal: toggleReveal,
                isFullscreen: fullscreen.isFullscreen,
                fullscreenSupported: fullscreen.isSupported,
                onToggleFullscreen: () => void fullscreen.toggle(),
              }
            : undefined
        }
        modeToggle={
          isAdmin && presentationMode === 'everyone'
            ? {
                enabled: presenterToggle,
                onToggle: () => {
                  setPresenterToggle((value) => !value)
                  // Entering presenter mode starts every award hidden again.
                  setRevealed(new Set())
                },
              }
            : undefined
        }
      />
    </div>
  )
}
