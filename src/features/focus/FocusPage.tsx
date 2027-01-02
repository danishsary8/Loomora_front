import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type MouseEvent,
} from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button, Card, Input, SegmentedControl } from '@/components/ui'
import {
  ArrowUpRightIcon,
  ChevronRightIcon,
  ClockIcon,
  ExpandIcon,
  PauseIcon,
  PlayIcon,
  SpeakerIcon,
} from '@/components/ui/icons'
import { useSession } from '@/lib/api'
import { cn } from '@/lib/cn'
import { ExpandedFocus } from './ExpandedFocus'
import { FocusAlarmSettings } from './FocusAlarmSettings'
import { FocusAttachment } from './FocusAttachment'
import { FocusHistory } from './FocusHistory'
import { parseFocusLink } from './focusLink'
import { FocusReadout, LapList } from './FocusReadout'
import { MissingScheduleRecovery } from './MissingScheduleRecovery'
import { FocusRuntimeContext } from './focusRuntimeContext'
import type { FocusRuntime } from './focusRuntime'
import {
  isFocusSoundMuted,
  setFocusSoundMuted,
  subscribeToAlarmPreferences,
} from './focusAlarmPreferences'
import {
  customDurationLimits,
  isCountdownMinutes,
  maxLaps,
  phaseType,
  type TimerCommand,
  type TimerConfig,
} from './focusTimerState'
import { countdownPresetsMs, formatCentiseconds, getLap } from './timerMath'
import { useFocusSession } from './useFocusSession'
import { useRefreshFocusHistory } from './useFocusHistory'

const presets = Object.keys(countdownPresetsMs)
const [minMinutes, maxMinutes] = customDurationLimits
const subscribeToNoAlarm = () => () => undefined
const isNoAlarmActive = () => false

export function FocusPage() {
  const { t } = useTranslation()
  const runtime = useContext(FocusRuntimeContext)
  const generation = useSession((state) => state.generation)
  // Insights links straight to the history; client-side navigation does not scroll to a hash.
  useEffect(() => {
    if (window.location.hash === '#focus-history') {
      document.getElementById('focus-history')?.scrollIntoView()
    }
  }, [])
  return (
    <div className="mx-auto flex w-full max-w-xl min-w-0 flex-col gap-4 [overflow-wrap:anywhere] lg:max-w-none">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <h1 className="font-serif text-[2.6rem] font-bold leading-none tracking-tight text-ink lg:text-5xl">
          {t('pages.focus.title')}
        </h1>
        <a
          href="#focus-history"
          className="inline-flex min-h-touch items-center gap-1 rounded-md px-3 text-sm font-semibold text-primary hover:bg-primary-soft"
        >
          {t('focus.historyLink')}
          <ArrowUpRightIcon aria-hidden className="size-4 shrink-0" />
        </a>
      </header>
      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-stretch lg:gap-5">
        {runtime ? (
          <FocusSession key={generation} runtime={runtime} />
        ) : (
          <Card>
            {runtime === undefined ? (
              <p role="status">{t('focus.loading')}</p>
            ) : (
              <p role="alert">{t('focus.unavailable')}</p>
            )}
          </Card>
        )}
        <div
          id="focus-history"
          tabIndex={-1}
          className="min-w-0"
          onFocus={({ target, currentTarget }) => {
            if (
              target !== currentTarget &&
              currentTarget.contains(target) &&
              target.matches(':focus-visible')
            ) {
              // Check after the browser completes its own keyboard-focus scroll.
              requestAnimationFrame(() => {
                if (document.activeElement !== target) return
                const bottomInset = parseFloat(
                  getComputedStyle(document.documentElement).scrollPaddingBottom,
                )
                const bounds = target.getBoundingClientRect()
                if (bounds.top < 0 || bounds.bottom > window.innerHeight - bottomInset) {
                  target.scrollIntoView({ block: 'center', inline: 'nearest' })
                }
              })
            }
          }}
        >
          <FocusHistory />
        </div>
      </div>
    </div>
  )
}

function FocusSession({ runtime }: { runtime: FocusRuntime }) {
  const { t } = useTranslation()
  const { observed, pending, busy, actionError, run, reload } = useFocusSession(runtime)
  const [initialLink] = useState(() =>
    parseFocusLink(new URLSearchParams(window.location.search).get('link')),
  )
  useRefreshFocusHistory(pending)
  const [mode, setMode] = useState<TimerConfig['mode']>('countdown')
  const [minutes, setMinutes] = useState(() => {
    const planned = new URLSearchParams(window.location.search).get('minutes')
    return initialLink && planned && ['15', '25', '50', '90'].includes(planned)
      ? planned
      : presets[0]
  })
  const [preset, setPreset] = useState(minutes && !presets.includes(minutes) ? 'custom' : minutes)
  const [invalid, setInvalid] = useState(false)
  const [expandedId, setExpandedId] = useState<string>()
  const expandButton = useRef<HTMLButtonElement>(null)
  const fullscreenSurface = useRef<HTMLDivElement>(null)
  const wasExpanded = useRef(false)
  const minutesField = useRef<HTMLInputElement>(null)
  const primaryButton = useRef<HTMLButtonElement>(null)
  const stopButton = useRef<HTMLButtonElement | null>(null)
  const trackStopButton = useCallback((button: HTMLButtonElement | null) => {
    if (!button && stopButton.current === document.activeElement) primaryButton.current?.focus()
    stopButton.current = button
  }, [])
  const restorePrimary = useRef<'end' | 'retry' | { recoveringId: string }>()
  const snapshot = observed?.snapshot
  const expanded = expandedId !== undefined && expandedId === snapshot?.id
  if (expandedId !== undefined && !expanded) setExpandedId(undefined)
  const closeExpanded = useCallback(() => setExpandedId(undefined), [])
  const running = snapshot?.phase.status === 'running'
  const paused = snapshot?.phase.status === 'paused'
  const activeMode = snapshot?.config.mode ?? mode
  const lapCount = snapshot?.laps.length ?? 0
  const lapLimitReached = lapCount >= maxLaps
  const lapLimitId = useId()
  // Announce only the lap this tab recorded, never restored laps or laps from another tab.
  const [lapRequest, setLapRequest] = useState<{ id: string; count: number }>()
  const newLap =
    snapshot && lapRequest?.id === snapshot.id && lapCount === lapRequest.count
      ? snapshot.laps.at(-1)
      : undefined
  // The 1000th-lap announcement already states the limit, so Lap describes it again only
  // after focus has left it.
  const [limitHeardId, setLimitHeardId] = useState<string>()
  const describeLapLimit =
    lapLimitReached && (newLap === undefined || limitHeardId === snapshot?.id)
  const muted = useSyncExternalStore(subscribeToAlarmPreferences, isFocusSoundMuted)
  const alarm = runtime.countdownSound
  const alarmActive = useSyncExternalStore(
    alarm?.subscribe ?? subscribeToNoAlarm,
    alarm?.isActive ?? isNoAlarmActive,
  )
  useLayoutEffect(() => alarm?.enterFocus(), [alarm])
  const command: TimerCommand = running ? 'pause' : paused ? 'resume' : 'next'
  const duration = Number(preset === 'custom' ? minutes : preset)
  const durationError = t('focus.durationError', { min: minMinutes, max: maxMinutes })
  const retryable = pending?.some((session) => session.attempts > 0 && !session.blockedStatus)

  useEffect(() => {
    const endRemoved = restorePrimary.current === 'end' && snapshot === null
    const retryRemoved = restorePrimary.current === 'retry' && pending && !retryable
    const recovery = restorePrimary.current
    const recoveryRemoved =
      typeof recovery === 'object' &&
      pending &&
      !pending.some((session) => session.id === recovery.recoveringId && session.missingSchedule)
    if (endRemoved || retryRemoved || recoveryRemoved) {
      restorePrimary.current = undefined
      if (document.activeElement === document.body) primaryButton.current?.focus()
    }
  }, [snapshot, pending, retryable])

  useLayoutEffect(() => {
    if (!expanded && wasExpanded.current) {
      const target =
        expandButton.current ?? primaryButton.current ?? document.getElementById('main')
      target?.focus()
    }
    wasExpanded.current = expanded
  }, [expanded])

  function openExpanded(event: MouseEvent<HTMLButtonElement>) {
    if (!snapshot) return
    // Fullscreen can consume the activation that the form normally uses to unlock audio.
    event.stopPropagation()
    if (snapshot.config.mode === 'countdown') alarm?.unlock()
    // Mount the surface while the click still grants transient user activation.
    flushSync(() => setExpandedId(snapshot.id))
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      void fullscreenSurface.current?.requestFullscreen?.().catch(() => {
        // The modal is already open as an in-app fallback.
      })
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (snapshot) {
      run(() => runtime.command(snapshot, command))
      return
    }
    if (mode === 'countdown' && !isCountdownMinutes(duration)) {
      setInvalid(true)
      minutesField.current?.focus()
      return
    }
    primaryButton.current?.focus()
    const selected = new FormData(event.currentTarget).get('attachment')
    const attachment = typeof selected === 'string' ? selected : ''
    const [kind, id] = attachment.split(':')
    const link =
      kind === 'todo' ? { todo_id: id } : kind === 'schedule' ? { schedule_item_id: id } : {}
    run(() =>
      runtime.start({
        ...link,
        ...(mode === 'countdown' ? { mode, minutes: duration } : { mode }),
      }),
    )
  }

  function end(command: 'finish' | 'endEarly') {
    if (!snapshot || busy) return
    restorePrimary.current = 'end'
    run(() => runtime.command(snapshot, command), 'finish')
  }

  if (!observed || observed.error) {
    return (
      <Card className="flex flex-col items-start gap-3">
        {observed?.error ? (
          <>
            <p role="alert">{t('focus.unavailable')}</p>
            <Button variant="secondary" onClick={reload}>
              {t('focus.retry')}
            </Button>
          </>
        ) : (
          <p role="status">{t('focus.loading')}</p>
        )}
      </Card>
    )
  }

  const primaryLabel =
    snapshot?.phase.status === 'waiting'
      ? t(`focus.startPhase.${phaseType(snapshot.phase.index)}`)
      : snapshot
        ? t(running ? 'focus.pause' : 'focus.resume')
        : t('focus.start')

  const rejected = pending?.some((session) => session.blockedStatus && !session.missingSchedule)
  const missingSchedules = pending?.filter((session) => session.missingSchedule) ?? []
  const saving = pending?.some((session) => session.attempts === 0)
  const finishing = busy === 'finish'
  const failed = pending === null

  const timerCard = (
    <Card
      className={cn(
        'flex min-w-0 flex-col px-[min(1.5rem,4vw)] [container-type:inline-size]',
        expanded ? 'gap-2' : 'gap-2.5 sm:gap-4',
      )}
    >
      {(!snapshot || activeMode === 'countdown' || !expanded) && (
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {!snapshot && (
            <SegmentedControl
              label={t('focus.mode')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'countdown', label: t('focus.countdown') },
                { value: 'stopwatch', label: t('focus.stopwatch') },
              ]}
              className="min-w-[min(100%,10rem)] max-w-[22rem] flex-[1_1_10rem] flex-wrap bg-paper !p-0.5 [&>button]:min-w-11 [&>button]:max-w-full [&>button]:flex-[1_0_auto] [&>button]:!px-2 [&>button]:[overflow-wrap:break-word]"
            />
          )}
          {!snapshot && <div className="flex-1" />}
          {activeMode === 'countdown' && (
            <Button
              variant="secondary"
              className="size-11 !px-0 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary"
              aria-label={t('focus.muteSound')}
              aria-pressed={muted}
              title={t('focus.muteSound')}
              onClick={() => setFocusSoundMuted(!muted)}
            >
              <SpeakerIcon aria-hidden muted={muted} className="size-5 shrink-0" />
            </Button>
          )}
          {snapshot && !expanded && (
            <Button
              ref={expandButton}
              variant="secondary"
              className="size-11 !px-0"
              aria-label={t('focus.presentation.expand')}
              title={t('focus.presentation.expand')}
              aria-haspopup="dialog"
              onClick={openExpanded}
            >
              <ExpandIcon aria-hidden className="size-5 shrink-0" />
            </Button>
          )}
        </div>
      )}
      <FocusReadout
        expanded={expanded}
        runtime={runtime}
        snapshot={snapshot ?? null}
        mode={activeMode}
        minutes={isCountdownMinutes(duration) ? duration : undefined}
      />
      <div
        role="status"
        className="space-y-1 text-center text-sm font-medium text-muted empty:-mt-4"
      >
        {running && snapshot && (
          <p className="sr-only">
            {t('focus.running', {
              phase:
                activeMode === 'stopwatch'
                  ? t('focus.stopwatch')
                  : t(`focus.phase.${phaseType(snapshot.phase.index)}`),
            })}
          </p>
        )}
        {snapshot && newLap !== undefined && (
          <p className="sr-only">
            {t('focus.lapRecorded', {
              count: lapCount,
              time: formatCentiseconds(getLap(snapshot.laps.at(-2) ?? 0, newLap).splitMs),
            })}
            {lapLimitReached && ` ${t('focus.lapLimit', { max: maxLaps })}`}
          </p>
        )}
        {snapshot && observed.restoredId === snapshot.id && <p>{t('focus.restored')}</p>}
        {paused && <p>{t('focus.paused')}</p>}
        {snapshot?.phase.status === 'waiting' && (
          <p>
            {t('focus.waiting')}
            <span className="sr-only">
              {' '}
              {t('focus.nextPhase', {
                phase: t(`focus.phase.${phaseType(snapshot.phase.index)}`),
              })}
            </span>
          </p>
        )}
        {alarmActive && <p className="sr-only">{t('focus.alarm.active')}</p>}
        {(saving || finishing || busy === 'retry') && <p>{t('focus.saving')}</p>}
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        <div className="mx-auto flex w-full max-w-64 flex-col items-center gap-2.5 [&>button]:max-w-full [&>button]:px-4">
          <Button ref={primaryButton} type="submit" fullWidth aria-disabled={Boolean(busy)}>
            {!snapshot && <PlayIcon aria-hidden className="size-5 shrink-0" />}
            {running && activeMode === 'countdown' && !expanded && (
              <PauseIcon aria-hidden className="size-5 shrink-0 lg:hidden" />
            )}
            {primaryLabel}
          </Button>
          {snapshot &&
            (activeMode === 'stopwatch' ? (
              <Button
                variant="secondary"
                aria-disabled={Boolean(busy)}
                onClick={() => end('finish')}
              >
                {t('focus.finish')}
              </Button>
            ) : (
              <Button
                variant="secondary"
                aria-disabled={Boolean(busy)}
                onClick={() => end('endEarly')}
                className={expanded ? undefined : 'max-lg:w-full'}
              >
                {t('focus.endEarly')}
              </Button>
            ))}
        </div>
        {snapshot && activeMode === 'stopwatch' && (
          <div className="flex flex-wrap gap-2 [&>button]:min-w-11 [&>button]:max-w-full [&>button]:flex-auto [&>button]:px-3">
            <Button
              variant="secondary"
              aria-disabled={!running || Boolean(busy) || lapLimitReached}
              aria-describedby={describeLapLimit ? lapLimitId : undefined}
              onBlur={() => {
                if (lapLimitReached && newLap !== undefined) setLimitHeardId(snapshot.id)
              }}
              onClick={() => {
                if (!running || lapLimitReached) return
                setLapRequest({ id: snapshot.id, count: lapCount + 1 })
                run(() => runtime.command(snapshot, 'lap'))
              }}
            >
              {t('focus.lap')}
            </Button>
            <Button
              variant="secondary"
              aria-disabled={Boolean(busy)}
              onClick={() => end('endEarly')}
            >
              {t('focus.endEarly')}
            </Button>
          </div>
        )}
      </div>
      {!snapshot && mode === 'countdown' && (
        <>
          <fieldset className="min-w-0 border-t border-border-subtle pt-3">
            <legend className="sr-only">{t('focus.duration')}</legend>
            <p aria-hidden="true" className="mb-2 text-sm font-semibold text-ink">
              {t('focus.setYourPace')}
            </p>
            <div className="grid gap-2 [@container(min-width:12rem)]:grid-cols-2 [@container(min-width:18rem)]:grid-cols-4">
              {[...presets, 'custom'].map((value) => (
                <label key={value} className="relative min-w-0">
                  <input
                    type="radio"
                    name="countdown-duration"
                    value={value}
                    checked={preset === value}
                    className="peer absolute inset-0 m-0 size-full cursor-pointer opacity-0"
                    onChange={() => {
                      setPreset(value)
                      setInvalid(false)
                    }}
                  />
                  <span className="flex h-full min-h-touch min-w-0 flex-wrap items-center justify-center gap-x-1 rounded-md border-control border-border-control bg-paper px-1.5 py-1 text-center text-sm font-semibold transition-colors duration-fast ease-elemental [overflow-wrap:break-word] peer-hover:bg-subtle peer-checked:border-primary peer-checked:bg-primary peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                    {value === 'custom' ? t('focus.custom') : t('focus.preset', { minutes: value })}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {preset === 'custom' && (
            <Input
              ref={minutesField}
              label={t('focus.minutes')}
              type="number"
              inputMode="numeric"
              min={minMinutes}
              max={maxMinutes}
              step={1}
              value={minutes}
              error={invalid ? durationError : undefined}
              onChange={(event) => {
                setMinutes(event.target.value)
                setInvalid(false)
              }}
            />
          )}
        </>
      )}
      {!snapshot && (
        <div className="border-t border-border-subtle pt-3">
          <FocusAttachment initial={initialLink} />
        </div>
      )}
      {!snapshot && (
        <a
          href="#focus-history"
          className="flex min-h-touch items-center gap-2 border-t border-border-subtle px-1 pt-2 text-sm font-semibold text-ink hover:text-primary lg:hidden"
        >
          <ClockIcon aria-hidden className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">{t('focus.history.title')}</span>
          <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
        </a>
      )}
      {snapshot?.config.todo_id || snapshot?.config.schedule_item_id ? (
        <FocusAttachment active={{ ...snapshot.config, startedAt: snapshot.startedAt }} />
      ) : null}
      {alarmActive && (
        <Button
          variant="secondary"
          className="max-w-full self-center"
          ref={trackStopButton}
          onClick={() => alarm?.stop()}
        >
          {t('focus.alarm.stop')}
        </Button>
      )}
      {activeMode === 'stopwatch' && lapLimitReached && (
        <p id={lapLimitId} className="text-center text-sm text-muted">
          {t('focus.lapLimit', { max: maxLaps })}
        </p>
      )}
    </Card>
  )
  const commandAlert = actionError && (
    <p role="alert" className="text-sm text-danger">
      {t('focus.actionError')}
    </p>
  )
  const lapList = snapshot && snapshot.laps.length > 0 && <LapList laps={snapshot.laps} />

  return (
    <form
      className="flex min-w-0 flex-col gap-4 [&_button[aria-disabled=true]]:cursor-not-allowed [&_button[aria-disabled=true]]:opacity-50"
      onClick={() => {
        if (activeMode === 'countdown') alarm?.unlock()
      }}
      onSubmit={submit}
      noValidate
    >
      {expanded ? (
        <ExpandedFocus surfaceRef={fullscreenSurface} onExit={closeExpanded}>
          {timerCard}
          {commandAlert}
          {lapList}
        </ExpandedFocus>
      ) : (
        <>
          {timerCard}
          {commandAlert}
          {activeMode === 'countdown' && <FocusAlarmSettings />}
        </>
      )}
      {(failed || rejected || retryable) && (
        <Card className="flex flex-col items-start gap-2">
          <div role="alert" className="space-y-1 text-sm text-danger">
            {failed && <p>{t('focus.saveStatusError')}</p>}
            {rejected && <p>{t('focus.rejected')}</p>}
            {retryable && <p>{t('focus.saveFailed')}</p>}
          </div>
          {retryable && (
            <Button
              variant="secondary"
              aria-disabled={Boolean(busy)}
              onClick={() => {
                if (busy) return
                restorePrimary.current = 'retry'
                run(() => runtime.retryPending(), 'retry')
              }}
            >
              {t('focus.retrySave')}
            </Button>
          )}
          {failed && (
            <Button variant="secondary" onClick={reload}>
              {t('focus.retry')}
            </Button>
          )}
        </Card>
      )}
      <MissingScheduleRecovery
        sessions={missingSchedules}
        busy={Boolean(busy)}
        onConfirm={(id) => {
          if (busy) return
          restorePrimary.current = { recoveringId: id }
          run(() => runtime.saveWithoutSchedule(id), 'retry')
        }}
      />
      {!expanded && lapList}
    </form>
  )
}
