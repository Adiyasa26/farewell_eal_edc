import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { isEditableTarget, isOverlayOpen } from '@/components/nomination/use-typeform-keys'

/** Tracks and toggles document full screen (used for the big-screen presentation). */
export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isSupported, setIsSupported] = useState(false)

  useEffect(() => {
    setIsSupported(Boolean(document.fullscreenEnabled))
    const sync = () => setIsFullscreen(Boolean(document.fullscreenElement))
    sync()
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      toast.error('Full screen is not available in this browser.')
    }
  }, [])

  return { isFullscreen, isSupported, toggle }
}

/**
 * Marks the document while a presentation is mounted so CSS can hide the app
 * header in full screen. Leaves full screen when the presentation unmounts.
 */
export function usePresentationDocument() {
  useEffect(() => {
    const root = document.documentElement
    root.dataset.presentation = 'true'
    return () => {
      delete root.dataset.presentation
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])
}

export interface PresentationKeyHandlers {
  onPrev: () => void
  onNext: () => void
  /** Space / Enter / R. Only set in big-screen mode. */
  onToggleReveal?: () => void
  /** F. Only set in big-screen mode. */
  onToggleFullscreen?: () => void
}

/**
 * Presenter shortcuts. Ignored while typing or while a dialog/menu is open.
 * Space and Enter keep their native behavior on links and buttons outside the
 * control dock, so the breakdown toggle and header links still work.
 */
export function usePresentationKeys(handlers: PresentationKeyHandlers) {
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (isEditableTarget(event.target) || isOverlayOpen()) return

      const current = handlersRef.current
      const target = event.target instanceof HTMLElement ? event.target : null
      const inDock = target?.closest('[data-presentation-dock]') != null
      const onInteractive =
        target !== null && target !== document.body && target.closest('button, a, [role="button"]') !== null

      switch (event.key) {
        case 'ArrowUp':
        case 'ArrowLeft':
          event.preventDefault()
          current.onPrev()
          return
        case 'ArrowDown':
        case 'ArrowRight':
          event.preventDefault()
          current.onNext()
          return
        case ' ':
        case 'Enter':
          if (!current.onToggleReveal || (onInteractive && !inDock)) return
          event.preventDefault()
          if (!event.repeat) current.onToggleReveal()
          return
        case 'r':
        case 'R':
          if (!current.onToggleReveal || event.repeat) return
          event.preventDefault()
          current.onToggleReveal()
          return
        case 'f':
        case 'F':
          if (!current.onToggleFullscreen || event.repeat) return
          event.preventDefault()
          current.onToggleFullscreen()
          return
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
