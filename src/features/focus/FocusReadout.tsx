import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui'
import { Hills } from '@/components/ui/Hills'
import { SproutIcon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import { colors } from '@/styles/tokens'
import type { FocusRuntime } from './focusRuntime'
import { readCountdownCycle, type FocusTimerSnapshot, type TimerConfig } from './focusTimerState'
import { formatCentiseconds, getLap } from './timerMath'

interface ReadoutProps {
  runtime: FocusRuntime
  snapshot: FocusTimerSnapshot | null
  mode: TimerConfig['mode']
  minutes?: number
  expanded?: boolean
}

function sample(runtime: FocusRuntime, snapshot: FocusTimerSnapshot) {
  try {
    return runtime.readTime(snapshot)
  } catch {
    // The previous runtime can become invalid before React commits the new owner.
    return null
  }
}

export function FocusReadout({ runtime, snapshot, mode, minutes, expanded }: ReadoutProps) {
  const { t } = useTranslation()
  const [reading, setReading] = useState<{
    snapshot: FocusTimerSnapshot
    time: ReturnType<typeof sample>
  }>()
  useEffect(() => {
    if (!snapshot || snapshot.phase.status !== 'running') return
    let frame = 0
    let last: ReturnType<typeof sample>
    const update = () => {
      const time = sample(runtime, snapshot)
      if (
        time?.remainingMs == null ||
        last?.remainingMs == null ||
        Math.ceil(time.remainingMs / 1000) !== Math.ceil(last.remainingMs / 1000)
      ) {
        setReading({ snapshot, time })
      }
      last = time
      if (time) frame = requestAnimationFrame(update)
    }
    frame = requestAnimationFrame(update)
    return () => cancelAnimationFrame(frame)
  }, [runtime, snapshot])

  const time = snapshot
    ? reading?.snapshot === snapshot
      ? reading.time
      : sample(runtime, snapshot)
    : undefined
  const phaseType = time?.phaseType
  const stopwatch = mode === 'stopwatch'
  const value =
    time === null
      ? '—'
      : stopwatch
        ? formatCentiseconds(time?.elapsedMs ?? 0)
        : time?.remainingMs != null
          ? formatCentiseconds(Math.ceil(time.remainingMs / 1000) * 1000).slice(0, -3)
          : minutes === undefined
            ? '—'
            : t('focus.initialTime', { minutes: String(minutes).padStart(2, '0') })
  const heading = stopwatch ? t('focus.stopwatch') : t(`focus.phase.${phaseType ?? 'focus'}`)

  const total = (time?.elapsedMs ?? 0) + (time?.remainingMs ?? 0)
  const ratio = !stopwatch && time?.remainingMs != null && total > 0 ? time.remainingMs / total : 1
  const onBreak = Boolean(phaseType && phaseType !== 'focus')

  return (
    <div className="flex min-w-0 flex-col items-center gap-3 py-2 text-center">
      <div
        className={cn(
          'relative [container-type:inline-size]',
          expanded
            ? 'w-full max-w-[24rem]'
            : 'w-full max-w-[min(17rem,32svh)] [@media(max-height:680px)]:max-w-[11rem]',
        )}
      >
        <TimerRing ratio={ratio} onBreak={onBreak} />
        <div
          aria-hidden="true"
          className="absolute inset-[6%] overflow-hidden rounded-full bg-gradient-to-b from-paper via-paper to-category-study/70"
        >
          <div className="absolute inset-x-0 bottom-0 h-[32%] [mask-image:linear-gradient(transparent,black_60%)]">
            <Hills ground={colors.category.health} className="opacity-80" />
          </div>
        </div>
        <div className="absolute inset-0 flex min-w-0 flex-col items-center justify-center gap-1 px-[12%]">
          <SproutIcon
            className={cn(
              'h-icon-xl w-icon-xl shrink-0',
              onBreak ? 'text-warning' : 'text-primary',
            )}
          />
          <div
            role="timer"
            aria-label={t(stopwatch ? 'focus.elapsed' : 'focus.remaining')}
            className="max-w-full text-4xl font-bold leading-none tracking-tight text-ink tabular-nums [overflow-wrap:anywhere] supports-[width:1cqi]:text-[min(4.25rem,17cqi)]"
          >
            {value}
          </div>
          <p className="rounded-full bg-paper/95 px-2 text-sm font-semibold text-ink">{heading}</p>
        </div>
      </div>
      {snapshot && !stopwatch && (
        <p className="text-sm text-muted">
          {t('focus.cycle', readCountdownCycle(snapshot.phase.index))}
        </p>
      )}
    </div>
  )
}

const RING_VIEW = 100
const RING_STROKE = 3.5

/** Concept v3 progress ring: soft gradient stroke for the current phase (full for a stopwatch). */
function TimerRing({ ratio, onBreak }: { ratio: number; onBreak: boolean }) {
  const gradId = useId()
  const radius = RING_VIEW / 2 - RING_STROKE / 2
  const circumference = 2 * Math.PI * radius
  return (
    <svg
      viewBox={`0 0 ${RING_VIEW} ${RING_VIEW}`}
      className="block h-auto w-full -rotate-90"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={onBreak ? colors.accent : colors.primaryLight} />
          <stop offset="100%" stopColor={onBreak ? colors.warning : colors.primary} />
        </linearGradient>
      </defs>
      <circle
        cx={RING_VIEW / 2}
        cy={RING_VIEW / 2}
        r={radius}
        fill="none"
        stroke={colors.primarySoft}
        strokeWidth={RING_STROKE}
      />
      <circle
        cx={RING_VIEW / 2}
        cy={RING_VIEW / 2}
        r={radius}
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth={RING_STROKE}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - Math.min(Math.max(ratio, 0), 1))}
        className="transition-[stroke-dashoffset] duration-slow ease-elemental motion-reduce:transition-none"
      />
    </svg>
  )
}

export function LapList({ laps }: { laps: number[] }) {
  const { t } = useTranslation()
  return (
    <Card>
      <h2 className="text-lg font-semibold">{t('focus.laps')}</h2>
      <ol className="mt-2 divide-y divide-border-subtle">
        {laps.map((cumulative, index) => {
          const { splitMs, cumulativeMs } = getLap(laps[index - 1] ?? 0, cumulative)
          return (
            <li
              key={cumulative}
              className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm tabular-nums [overflow-wrap:anywhere]"
            >
              <span className="font-semibold">{t('focus.lapNumber', { count: index + 1 })}</span>
              <span>{t('focus.split', { time: formatCentiseconds(splitMs) })}</span>
              <span className="text-muted">
                {t('focus.total', { time: formatCentiseconds(cumulativeMs) })}
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}
