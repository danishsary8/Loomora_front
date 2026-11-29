import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import {
  dayPeriodLabels,
  formatHourLabel,
  fromClockParts,
  toClockParts,
  type ClockParts,
  type DayPeriod,
} from '@/lib/time/time'
import { popoverMotion } from '@/styles/motion'
import { Button } from './Button'
import { pressSm } from './press'

/** Row height of a wheel item in px; the wheel shows five rows. */
const ROW = 40
const VISIBLE_ROWS = 5
const PANEL_WIDTH = 320
const GAP = 8
const DEFAULT_TIME = '09:00'
const PRESETS = ['09:00', '12:00', '16:00', '18:00'] as const
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1)
const MINUTES = Array.from({ length: 60 }, (_, index) => index)
const PERIODS: readonly DayPeriod[] = ['am', 'pm']
const FOCUSABLE = 'button:not([disabled]), [tabindex="0"]'

interface TimePickerProps {
  open: boolean
  title: string
  /** 24-hour wall time to start from, or null for none yet. */
  value: string | null
  anchorRef: RefObject<HTMLElement | null>
  onDone: (wallTime: string) => void
  onClose: () => void
}

/**
 * Wheel time picker with AM / PM and presets. A small popover beside its field on wide
 * screens and a bottom card on phones. Escape and the backdrop close it without changes.
 */
export function TimePicker({ open, ...props }: TimePickerProps) {
  return createPortal(
    <AnimatePresence>{open && <TimePickerPanel {...props} />}</AnimatePresence>,
    document.body,
  )
}

function TimePickerPanel({
  title,
  value,
  anchorRef,
  onDone,
  onClose,
}: Omit<TimePickerProps, 'open'>) {
  const { t, i18n } = useTranslation()
  const reduced = Boolean(useReducedMotion())
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const [parts, setParts] = useState<ClockParts>(() => toClockParts(value ?? DEFAULT_TIME))
  const position = useAnchoredPosition(anchorRef, panelRef)
  const periods = dayPeriodLabels(i18n.language)
  const selected = fromClockParts(parts)

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const container: HTMLElement = panel
    const previouslyFocused = document.activeElement as HTMLElement | null
    panel.querySelector<HTMLElement>('[role="spinbutton"]')?.focus({ preventScroll: true })

    // A native listener on the panel runs before a surrounding sheet's document listener.
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        onClose()
      } else if (event.key === 'Tab') {
        event.stopPropagation()
        trapFocus(event, container)
      }
    }
    panel.addEventListener('keydown', onKeyDown)
    return () => {
      panel.removeEventListener('keydown', onKeyDown)
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true })
    }
  }, [onClose])

  return (
    <div data-sheet-portal="true" className="fixed inset-0 z-[60]">
      <m.div
        data-testid="time-picker-backdrop"
        className="absolute inset-0 bg-ink/25 sm:bg-transparent"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <m.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={position ?? undefined}
        className={cn(
          'absolute flex flex-col gap-4 border-hairline border-border-subtle bg-paper p-4 shadow-soft-md',
          'inset-x-0 bottom-0 rounded-t-lg pb-[max(1rem,env(safe-area-inset-bottom))]',
          'sm:inset-auto sm:w-[320px] sm:rounded-lg sm:pb-4',
          !position && 'sm:invisible',
        )}
        {...popoverMotion(reduced)}
      >
        <h2 id={titleId} className="text-center text-base font-bold text-ink">
          {title}
        </h2>

        <div className="relative mx-auto flex w-full max-w-[17rem] items-center justify-center">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-10 -translate-y-1/2 rounded-md bg-primary-soft"
          />
          <Wheel
            label={t('timePicker.hour')}
            items={HOURS.map(String)}
            index={parts.hour - 1}
            onChange={(index) => setParts((current) => ({ ...current, hour: index + 1 }))}
            reduced={reduced}
          />
          <span aria-hidden="true" className="relative pb-1 text-2xl font-semibold text-ink">
            :
          </span>
          <Wheel
            label={t('timePicker.minute')}
            items={MINUTES.map((minute) => String(minute).padStart(2, '0'))}
            index={parts.minute}
            onChange={(index) => setParts((current) => ({ ...current, minute: index }))}
            reduced={reduced}
          />
          <Wheel
            label={t('timePicker.period')}
            items={PERIODS.map((period) => periods[period])}
            index={PERIODS.indexOf(parts.period)}
            onChange={(index) =>
              setParts((current) => ({ ...current, period: PERIODS[index] ?? current.period }))
            }
            reduced={reduced}
          />
        </div>

        <div className="flex flex-col gap-2">
          <p id={`${titleId}-presets`} className="text-sm font-semibold text-muted">
            {t('timePicker.presets')}
          </p>
          <div
            role="group"
            aria-labelledby={`${titleId}-presets`}
            className="grid grid-cols-4 gap-2"
          >
            {PRESETS.map((preset) => {
              const active = preset === selected
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setParts(toClockParts(preset))}
                  className={cn(
                    'min-h-touch rounded-md border-control px-1 text-sm font-semibold',
                    active
                      ? 'border-primary bg-primary-soft text-primary'
                      : 'border-border-subtle bg-paper text-ink hover:bg-subtle',
                    pressSm,
                  )}
                >
                  {formatHourLabel(preset, i18n.language)}
                </button>
              )
            })}
          </div>
        </div>

        <Button size="lg" fullWidth onClick={() => onDone(selected)}>
          {t('timePicker.done')}
        </Button>
      </m.div>
    </div>
  )
}

interface WheelProps {
  label: string
  items: string[]
  index: number
  onChange: (index: number) => void
  reduced: boolean
}

/** One scroll-snapping column. Keyboard: arrows, Page Up / Down, Home, End. */
function Wheel({ label, items, index, onChange, reduced }: WheelProps) {
  const ref = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const last = items.length - 1

  // Scroll to the chosen row when it changes from outside the scroll (keys, presets, taps).
  useLayoutEffect(() => {
    const wheel = ref.current
    if (!wheel || Math.round(wheel.scrollTop / ROW) === index) return
    const smooth = mounted.current && !reduced
    if (smooth && wheel.scrollTo) wheel.scrollTo({ top: index * ROW, behavior: 'smooth' })
    else wheel.scrollTop = index * ROW
  }, [index, reduced])
  useEffect(() => {
    mounted.current = true
  }, [])

  function onScroll() {
    const wheel = ref.current
    if (!wheel) return
    const next = Math.min(last, Math.max(0, Math.round(wheel.scrollTop / ROW)))
    if (next !== index) onChange(next)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = {
      ArrowUp: index - 1,
      ArrowDown: index + 1,
      PageUp: index - 5,
      PageDown: index + 5,
      Home: 0,
      End: last,
    }
    const next = steps[event.key]
    if (next === undefined) return
    event.preventDefault()
    onChange(Math.min(last, Math.max(0, next)))
  }

  return (
    <div
      ref={ref}
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={index}
      aria-valuetext={items[index]}
      onScroll={onScroll}
      onKeyDown={onKeyDown}
      style={{ height: ROW * VISIBLE_ROWS, paddingBlock: ROW * 2 }}
      className={cn(
        'relative w-16 shrink-0 snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-md text-center outline-none',
        '[mask-image:linear-gradient(to_bottom,transparent,black_35%,black_65%,transparent)]',
        '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        'focus-visible:ring-2 focus-visible:ring-primary',
      )}
    >
      {items.map((item, itemIndex) => {
        const distance = Math.abs(itemIndex - index)
        return (
          <div
            key={item}
            aria-hidden="true"
            onClick={() => onChange(itemIndex)}
            style={{ height: ROW }}
            className={cn(
              'flex cursor-pointer snap-center items-center justify-center tabular-nums transition-[color,font-size] duration-fast ease-elemental',
              distance === 0 && 'text-[1.625rem] font-semibold text-ink',
              distance === 1 && 'text-xl text-muted',
              distance > 1 && 'text-lg text-muted/60',
            )}
          >
            {item}
          </div>
        )
      })}
    </div>
  )
}

/** Fixed position beside the anchor on wide screens; null on phones (the CSS docks it). */
function useAnchoredPosition(
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    function place() {
      const anchor = anchorRef.current?.getBoundingClientRect()
      const panel = panelRef.current
      if (!anchor || !panel || !window.matchMedia?.('(min-width: 640px)').matches) {
        setPosition(null)
        return
      }
      const height = panel.offsetHeight
      const below = anchor.bottom + GAP
      const fitsBelow = below + height <= window.innerHeight - GAP
      const top = fitsBelow ? below : Math.max(GAP, anchor.top - GAP - height)
      const left = Math.min(Math.max(GAP, anchor.left), window.innerWidth - PANEL_WIDTH - GAP)
      setPosition({ top, left })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchorRef, panelRef])

  return position
}

function trapFocus(event: globalThis.KeyboardEvent, panel: HTMLElement) {
  const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE))
  const first = items[0]
  const lastItem = items[items.length - 1]
  if (!first || !lastItem) return
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    lastItem.focus()
  } else if (!event.shiftKey && document.activeElement === lastItem) {
    event.preventDefault()
    first.focus()
  }
}
