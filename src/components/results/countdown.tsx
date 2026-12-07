import { useHydrated } from '@tanstack/react-router'
import { Fragment, useEffect, useRef, useState } from 'react'

function splitRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
  }
}

/**
 * Live `Days : Hours : Minutes : Seconds` countdown. Calls `onComplete` once
 * when the target passes. Renders placeholders until hydrated because the
 * server clock and the viewer's clock differ.
 */
export function Countdown({ target, onComplete }: { target: string; onComplete?: () => void }) {
  const hydrated = useHydrated()
  const targetMs = new Date(target).getTime()
  const [now, setNow] = useState(() => Date.now())
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  })

  useEffect(() => {
    completedRef.current = false
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [targetMs])

  const remaining = targetMs - now

  useEffect(() => {
    if (!hydrated || completedRef.current || !Number.isFinite(targetMs)) return
    if (remaining <= 0) {
      completedRef.current = true
      onCompleteRef.current?.()
    }
  }, [hydrated, remaining, targetMs])

  const parts = splitRemaining(remaining)
  const units: Array<{ label: string; value: number }> = [
    { label: 'Days', value: parts.days },
    { label: 'Hours', value: parts.hours },
    { label: 'Minutes', value: parts.minutes },
    { label: 'Seconds', value: parts.seconds },
  ]

  return (
    <div className="flex items-start justify-center gap-2 sm:gap-3" role="timer" aria-live="off">
      {units.map((unit, index) => (
        <Fragment key={unit.label}>
          {index > 0 && (
            <span aria-hidden className="pt-2 text-2xl font-light text-muted-foreground sm:text-3xl">
              :
            </span>
          )}
          <div className="flex min-w-14 flex-col items-center gap-1 sm:min-w-18">
            <span className="rounded-lg bg-muted px-2 py-1.5 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
              {hydrated ? String(unit.value).padStart(2, '0') : '--'}
            </span>
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{unit.label}</span>
          </div>
        </Fragment>
      ))}
    </div>
  )
}
