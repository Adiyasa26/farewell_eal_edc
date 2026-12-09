import { useEffect, useRef } from 'react'
import { letterKeyToIndex } from '@/lib/format'

export interface TypeformKeyHandlers {
  /** A–Z: index of the visible option (A = 0). */
  onLetter?: (index: number) => void
  onEnter?: () => void
  /** Backspace / Escape. */
  onBack?: () => void
  onPrev?: () => void
  onNext?: () => void
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

/** Radix overlays (dialogs, menus, popovers) own the keyboard while open. */
export function isOverlayOpen(): boolean {
  return Boolean(
    document.querySelector(
      '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [role="listbox"]',
    ),
  )
}

/**
 * Typeform keyboard shortcuts. Disabled while focus is in a text field or an
 * overlay is open. Enter only takes over on choice options or the page body,
 * so other focused buttons keep their native Enter behavior.
 */
export function useTypeformKeys(handlers: TypeformKeyHandlers, enabled = true) {
  const handlersRef = useRef(handlers)

  useEffect(() => {
    handlersRef.current = handlers
  })

  useEffect(() => {
    if (!enabled) return

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      if (isEditableTarget(event.target) || isOverlayOpen()) return

      const current = handlersRef.current
      const target = event.target instanceof HTMLElement ? event.target : null
      const onInteractive =
        target !== null &&
        target !== document.body &&
        target.closest('button, a, [role="button"]') !== null &&
        target.closest('[data-choice-option]') === null

      switch (event.key) {
        case 'Enter': {
          if (onInteractive || !current.onEnter) return
          event.preventDefault()
          current.onEnter()
          return
        }
        case 'Backspace':
        case 'Escape': {
          if (!current.onBack) return
          event.preventDefault()
          current.onBack()
          return
        }
        case 'ArrowUp': {
          if (!current.onPrev) return
          event.preventDefault()
          current.onPrev()
          return
        }
        case 'ArrowDown': {
          if (!current.onNext) return
          event.preventDefault()
          current.onNext()
          return
        }
        default: {
          if (event.shiftKey || !current.onLetter) return
          const index = letterKeyToIndex(event.key)
          if (index < 0) return
          event.preventDefault()
          current.onLetter(index)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
