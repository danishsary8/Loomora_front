import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MinusIcon, PlusIcon } from '@/components/ui/icons'
import { iconActionClass } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { LocalDate } from '@/features/todos/types'
import { ChoiceRow } from './ChoiceRow'
import { TrackerError } from './TrackerError'
import { EMPTY_DAY_LOG, ENERGY_LEVELS, MAX_WATER_GLASSES, MOODS, WATER_GOAL } from './types'
import { useDayLog, useSaveDayLog } from './useTrackers'

/**
 * Water, mood and energy for one day. Every change saves the whole log, so the controls wait
 * until the saved log has loaded: a tap before then would overwrite it with blanks.
 */
export function DayTrackersCard({ date }: { date: LocalDate }) {
  const { t } = useTranslation()
  const headingId = useId()
  const saved = useDayLog(date)
  const log = saved.data ?? EMPTY_DAY_LOG
  const loading = saved.data === undefined
  const save = useSaveDayLog(date)

  return (
    <section
      aria-labelledby={headingId}
      aria-busy={saved.isPending}
      className="flex flex-col gap-4 rounded-lg border-hairline border-border-subtle bg-paper p-4 shadow-soft-sm"
    >
      <h2 id={headingId} className="text-base font-bold leading-tight">
        {t('trackers.title')}
      </h2>
      {saved.isLoadingError ? (
        <TrackerError message={t('trackers.loadError')} onRetry={() => void saved.refetch()} />
      ) : (
        <>
          <WaterTracker
            glasses={log.water_glasses}
            disabled={loading}
            onStep={(step) =>
              save.mutate(({ water_glasses }) => ({
                water_glasses: Math.min(MAX_WATER_GLASSES, Math.max(0, water_glasses + step)),
              }))
            }
          />
          <TrackerField label={t('trackers.mood')}>
            <ChoiceRow
              label={t('trackers.mood')}
              options={MOODS.map((mood) => ({ value: mood, label: t(`trackers.moods.${mood}`) }))}
              value={log.mood}
              disabled={loading}
              onChange={(mood) => save.mutate(() => ({ mood }))}
            />
          </TrackerField>
          <TrackerField label={t('trackers.energy')}>
            <ChoiceRow
              label={t('trackers.energy')}
              options={ENERGY_LEVELS.map((level) => ({ value: level, label: String(level) }))}
              value={log.energy}
              disabled={loading}
              onChange={(energy) => save.mutate(() => ({ energy }))}
            />
          </TrackerField>
          {save.isError && <TrackerError message={t('today.saveError')} />}
        </>
      )}
    </section>
  )
}

function TrackerField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <p aria-hidden="true" className="text-sm font-semibold text-muted">
        {label}
      </p>
      {children}
    </div>
  )
}

interface WaterTrackerProps {
  glasses: number
  disabled: boolean
  onStep: (step: 1 | -1) => void
}

function WaterTracker({ glasses, disabled, onStep }: WaterTrackerProps) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted">{t('trackers.water')}</p>
          <p aria-live="polite" className="font-bold tabular-nums">
            {t('trackers.glasses', { count: glasses, goal: WATER_GOAL })}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            className={cn(
              iconActionClass,
              'border-control border-border-control disabled:opacity-40',
            )}
            aria-label={t('trackers.removeGlass')}
            disabled={disabled || glasses === 0}
            onClick={() => onStep(-1)}
          >
            <MinusIcon className="size-5" />
          </button>
          <button
            type="button"
            className={cn(
              iconActionClass,
              'border-control border-border-control disabled:opacity-40',
            )}
            aria-label={t('trackers.addGlass')}
            disabled={disabled || glasses >= MAX_WATER_GLASSES}
            onClick={() => onStep(1)}
          >
            <PlusIcon className="size-5" />
          </button>
        </div>
      </div>
      <div aria-hidden="true" className="flex gap-1">
        {Array.from({ length: WATER_GOAL }, (_, index) => (
          <span
            key={index}
            className={cn(
              'h-2 flex-1 rounded-full transition-colors duration-fast',
              index < glasses ? 'bg-category-accent-study' : 'bg-subtle',
            )}
          />
        ))}
      </div>
    </div>
  )
}
