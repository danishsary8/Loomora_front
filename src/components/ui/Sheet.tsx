import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { sheetBackdropMotion, sheetPanelMotion, sidePanelMotion } from '@/styles/motion'
import { CloseIcon } from './icons'
import { pressSm } from './press'

export interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /** Element to focus on open (e.g. a title field). Defaults to the first focusable element. */
  initialFocusRef?: RefObject<HTMLElement | null>
  /**
   * `sheet` (default) scrolls as one bottom sheet. `panel` is a tall sheet on phones and a
   * full-height panel docked right from `md`; its children fill it and manage their own scroll.
   */
  variant?: 'sheet' | 'panel'
  /** Shown before the title. */
  icon?: ReactNode
  /** Ignore backdrop taps, e.g. while a form has unsaved text; Escape and Close still work. */
  keepOpenOnBackdrop?: boolean
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const PORTAL_ATTR = 'data-sheet-portal'

// Reference-counted background lock state so overlapping/sequential sheets and exit animations
// never prematurely unlock `#root` or leave stale `inert` attributes behind.
const lockCounts = new Map<HTMLElement, { count: number; hadInert: boolean }>()

function lockBackground(): () => void {
  const locked: HTMLElement[] = []
  for (const child of Array.from(document.body.children)) {
    if (!(child instanceof HTMLElement)) continue
    if (child.hasAttribute(PORTAL_ATTR)) continue
    const existing = lockCounts.get(child)
    if (existing) {
      existing.count += 1
    } else {
      const hadInert = child.hasAttribute('inert')
      lockCounts.set(child, { count: 1, hadInert })
      if (!hadInert) child.setAttribute('inert', '')
    }
    locked.push(child)
  }

  return () => {
    for (const el of locked) {
      const entry = lockCounts.get(el)
      if (!entry) continue
      entry.count -= 1
      if (entry.count <= 0) {
        lockCounts.delete(el)
        if (!entry.hadInert) el.removeAttribute('inert')
      }
    }
  }
}

/** Bottom sheet dialog: Escape and backdrop close it, background is inert, focus stays inside. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  initialFocusRef,
  variant = 'sheet',
  icon,
  keepOpenOnBackdrop = false,
}: SheetProps) {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  // Latest onClose for the key handler, without re-running the open effect.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const unlockBackground = lockBackground()

    const panel = panelRef.current
    const first = initialFocusRef?.current ?? panel?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? panel)?.focus()

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      if (!firstItem || !lastItem) return
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault()
        lastItem.focus()
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault()
        firstItem.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      unlockBackground()
      if (previouslyFocused?.isConnected) {
        previouslyFocused.focus()
      } else {
        document.getElementById('main')?.focus({ preventScroll: true })
      }
    }
  }, [open, initialFocusRef])

  const reduced = Boolean(reduceMotion)
  const docked = useMediaQuery('(min-width: 768px)')
  const isPanel = variant === 'panel'
  const backdropMotion = sheetBackdropMotion(reduced)
  const panelMotion = isPanel ? sidePanelMotion(reduced, docked) : sheetPanelMotion(reduced)

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          data-sheet-portal="true"
          className={cn(
            'fixed inset-0 z-50 flex items-end justify-center',
            isPanel && 'md:items-stretch md:justify-end',
          )}
        >
          <m.div
            data-testid="sheet-backdrop"
            className="absolute inset-0 bg-ink/40"
            {...backdropMotion}
            onClick={keepOpenOnBackdrop ? undefined : onClose}
          />
          <m.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={cn(
              'relative w-full rounded-t-lg border-t border-border-subtle bg-paper pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] pt-3 shadow-soft-sheet focus-visible:outline-none',
              isPanel
                ? 'flex h-[92dvh] max-w-xl flex-col overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))] md:h-dvh md:max-w-[28rem] md:rounded-none md:border-l md:border-t-0 md:pt-5'
                : 'max-h-[90dvh] max-w-lg overflow-y-auto overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]',
            )}
            {...panelMotion}
          >
            <div
              aria-hidden="true"
              className={cn(
                'mx-auto mb-3 h-1.5 w-10 shrink-0 rounded-full bg-border-control/50',
                isPanel && 'md:hidden',
              )}
            />
            <div
              className={cn('flex items-center justify-between gap-3', isPanel ? 'mb-3' : 'mb-4')}
            >
              <h2
                id={titleId}
                className="flex min-w-0 items-center gap-2.5 font-heading text-2xl font-bold leading-tight text-ink"
              >
                {icon}
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('common.close')}
                className={`grid size-11 shrink-0 place-items-center rounded-md border-control border-border-control bg-paper text-ink hover:bg-subtle ${pressSm}`}
              >
                <CloseIcon className="size-5" />
              </button>
            </div>
            {children}
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
