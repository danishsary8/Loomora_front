import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { m, useReducedMotion } from 'framer-motion'
import { Button, iconActionClass, pressSmAny } from '@/components/ui'
import { BellIcon, CheckIcon, ChevronDownIcon, CloseIcon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { SNOOZE_MINUTES, type SnoozeMinutes } from '@/features/todos/types'

export type ReminderAction = 'done' | 'dismiss' | SnoozeMinutes

interface ReminderBannerProps {
  title: string
  remindAt: string | null
  busy: boolean
  error?: string
  onAction: (action: ReminderAction) => void
}

export function ReminderBanner({ title, remindAt, busy, error, onAction }: ReminderBannerProps) {
  const { t } = useTranslation()
  const { instant } = useClockDisplay()
  const [expanded, setExpanded] = useState(false)
  const snooze = useRef<HTMLButtonElement>(null)
  const firstOption = useRef<HTMLButtonElement>(null)
  const optionsId = useId()
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    if (expanded) firstOption.current?.focus()
  }, [expanded])

  function closeOptions() {
    setExpanded(false)
    snooze.current?.focus()
  }

  return (
    <section
      aria-label={t('reminders.label')}
      className="mx-auto w-full max-w-2xl px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] md:max-w-6xl md:px-6"
    >
      <m.div
        {...reminderEnter(Boolean(reduceMotion))}
        className="relative overflow-hidden rounded-lg border-hairline border-border-subtle bg-paper shadow-soft-md"
      >
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-accent" />
        {/* A container, so large text stacks the buttons, drops the bell and puts the text under the close button. */}
        <div className="flex flex-col gap-3 p-4 pl-5 [container-type:inline-size]">
          <div className="flex flex-wrap items-start gap-3">
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-md bg-accent/25 text-ink [@container(max-width:14rem)]:hidden"
            >
              <BellIcon className="h-icon-md w-icon-md" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 [@container(max-width:14rem)]:order-last [@container(max-width:14rem)]:basis-full">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted [overflow-wrap:anywhere]">
                {t('reminders.label')}
                {remindAt && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {t('reminders.scheduledFor', { time: instant(remindAt) })}
                    </span>
                  </>
                )}
              </p>
              <h2
                tabIndex={-1}
                className="font-heading text-lg font-bold leading-snug text-ink [overflow-wrap:anywhere]"
              >
                {title}
              </h2>
            </div>
            <button
              type="button"
              aria-label={t('reminders.dismiss')}
              aria-disabled={busy}
              onClick={() => onAction('dismiss')}
              className={cn(iconActionClass, '-mr-2 -mt-2 ml-auto shrink-0')}
            >
              <CloseIcon className="h-icon-md w-icon-md" />
            </button>
          </div>
          <div className="grid gap-2 [@container(min-width:14rem)]:grid-cols-2">
            <Button aria-disabled={busy} onClick={() => onAction('done')}>
              <CheckIcon className="h-icon-sm w-icon-sm" />
              {t('reminders.done')}
            </Button>
            <Button
              ref={snooze}
              variant="secondary"
              aria-controls={optionsId}
              aria-expanded={expanded}
              aria-disabled={busy}
              onClick={() => {
                if (busy) return
                if (expanded) closeOptions()
                else setExpanded(true)
              }}
            >
              {t('reminders.snooze')}
              <ChevronDownIcon
                className={cn(
                  'h-icon-sm w-icon-sm transition-transform duration-fast ease-elemental motion-reduce:transition-none',
                  expanded && 'rotate-180',
                )}
              />
            </Button>
          </div>
          <div
            id={optionsId}
            hidden={!expanded}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !busy) {
                event.stopPropagation()
                closeOptions()
              }
            }}
          >
            <div
              role="group"
              aria-label={t('reminders.snoozeFor')}
              className="grid gap-2 [@container(min-width:12rem)]:grid-cols-2 [@container(min-width:26rem)]:grid-cols-4"
            >
              {SNOOZE_MINUTES.map((minutes, index) => (
                <button
                  key={minutes}
                  type="button"
                  ref={index === 0 ? firstOption : undefined}
                  aria-disabled={busy}
                  onClick={() => onAction(minutes)}
                  className={cn(
                    'min-h-touch rounded-full border-hairline border-border-control bg-subtle/60 px-3 text-sm font-semibold text-ink transition-colors duration-fast ease-elemental hover:bg-primary-soft aria-disabled:opacity-50',
                    pressSmAny,
                  )}
                >
                  {t('reminders.minutes', { count: minutes })}
                </button>
              ))}
            </div>
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-md bg-danger/5 px-3 py-2 text-sm font-semibold text-danger"
            >
              {error}
            </p>
          )}
        </div>
      </m.div>
    </section>
  )
}

/** Slides down from the top once; appears at once with reduced motion. */
function reminderEnter(reduced: boolean) {
  return reduced
    ? {}
    : {
        initial: { opacity: 0, y: -12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
      }
}
