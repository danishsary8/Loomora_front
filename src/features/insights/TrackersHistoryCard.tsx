import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui'
import { cn } from '@/lib/cn'
import type { LocalDate } from '@/features/todos/types'
import { summarizeTrackers, type TrackerSummary } from '@/features/trackers/trackerSummary'
import { type TrackerDay, WATER_GOAL } from '@/features/trackers/types'
import { useTrackerStats } from '@/features/trackers/useTrackers'
import { formatCalendarDate } from './formatCalendarDate'

interface TrackersHistoryCardProps {
  from: LocalDate
  to: LocalDate
  today: LocalDate
  locale: string
}

/** Water, energy, mood and habits over the Insights range. Hidden until something is tracked. */
export function TrackersHistoryCard({ from, to, today, locale }: TrackersHistoryCardProps) {
  const { t } = useTranslation()
  const headingId = useId()
  const stats = useTrackerStats(from, to)
  if (!stats.data) return null
  const summary = summarizeTrackers(stats.data, today)
  if (summary.isEmpty) return null

  return (
    <Card>
      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <h2 id={headingId} className="font-heading text-lg font-semibold text-ink">
          {t('insights.trackers.title')}
        </h2>
        <WaterChart days={stats.data.days} today={today} locale={locale} />
        <TrackerTiles summary={summary} locale={locale} />
        <TrackerTable days={summary.days} hasHabits={stats.data.habits_total > 0} locale={locale} />
      </section>
    </Card>
  )
}

const CHART_HEIGHT = 112

interface WaterChartProps {
  days: TrackerDay[]
  today: LocalDate
  locale: string
}

/** The whole range keeps its slots, so the axis stays the same; days still ahead stay empty. */
function WaterChart({ days, today, locale }: WaterChartProps) {
  const { t } = useTranslation()
  const top = Math.max(WATER_GOAL, ...days.map(({ water_glasses }) => water_glasses))
  const goalBottom = (WATER_GOAL / top) * CHART_HEIGHT
  const first = days[0]
  const last = days.at(-1)

  return (
    <figure className="flex flex-col gap-1.5">
      <figcaption className="flex items-center justify-between gap-3 text-sm font-semibold text-muted">
        <span>{t('insights.trackers.water')}</span>
        <span aria-hidden="true" className="flex items-center gap-1.5 text-xs">
          <span className="w-4 border-t-2 border-dashed border-border-control" />
          {t('insights.trackers.goalLine', { goal: WATER_GOAL })}
        </span>
      </figcaption>
      <div
        role="img"
        aria-label={t('insights.trackers.chartLabel', { count: days.length })}
        className="relative"
        style={{ height: CHART_HEIGHT }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 border-t-2 border-dashed border-border-control"
          style={{ bottom: goalBottom }}
        />
        <div
          aria-hidden="true"
          className={cn('absolute inset-0 flex items-end', days.length > 31 ? 'gap-px' : 'gap-0.5')}
        >
          {days.map((day, index) => (
            <div
              key={day.date}
              className="group relative flex h-full min-w-0 flex-1 items-end justify-center"
            >
              <div
                className="w-full max-w-10 rounded-t-[4px] bg-category-accent-study"
                style={{ height: (day.water_glasses / top) * CHART_HEIGHT }}
              />
              {day.date <= today && (
                <span
                  className={cn(
                    'pointer-events-none absolute top-0 z-10 hidden whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs font-semibold text-white shadow-soft-md group-hover:block',
                    index < days.length / 2 ? 'left-0' : 'right-0',
                  )}
                >
                  {t('insights.trackers.barTip', {
                    date: formatCalendarDate(day.date, locale),
                    count: day.water_glasses,
                  })}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      {first && last && (
        <div aria-hidden="true" className="flex justify-between text-xs font-semibold text-muted">
          <span>{formatCalendarDate(first.date, locale)}</span>
          {last !== first && <span>{formatCalendarDate(last.date, locale)}</span>}
        </div>
      )}
    </figure>
  )
}

function TrackerTiles({ summary, locale }: { summary: TrackerSummary; locale: string }) {
  const { t } = useTranslation()
  const oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const none = t('insights.trackers.none')
  const tiles = [
    {
      label: t('insights.trackers.water'),
      value:
        summary.waterAverage === null
          ? none
          : t('insights.trackers.waterAverage', { value: oneDecimal.format(summary.waterAverage) }),
      note: t('insights.trackers.goalDays', { count: summary.goalDays, goal: WATER_GOAL }),
    },
    {
      label: t('insights.trackers.energy'),
      value:
        summary.energyAverage === null
          ? none
          : t('insights.trackers.energyAverage', {
              value: oneDecimal.format(summary.energyAverage),
            }),
    },
    {
      label: t('insights.trackers.mood'),
      value: summary.topMood
        ? t('insights.trackers.mostly', { mood: t(`trackers.moods.${summary.topMood}`) })
        : none,
    },
    {
      label: t('insights.trackers.habits'),
      value:
        summary.habitsPossible === 0
          ? none
          : t('insights.trackers.habitsDone', {
              done: summary.habitsDone,
              possible: summary.habitsPossible,
            }),
    },
  ]

  return (
    <dl className="grid grid-cols-2 gap-3">
      {tiles.map(({ label, value, note }) => (
        <div key={label} className="flex flex-col gap-0.5 rounded-md bg-subtle p-3">
          <dt className="text-sm font-semibold text-muted">{label}</dt>
          <dd className="font-bold tabular-nums text-ink">{value}</dd>
          {note && <dd className="text-sm text-muted">{note}</dd>}
        </div>
      ))}
    </dl>
  )
}

interface TrackerTableProps {
  days: TrackerDay[]
  hasHabits: boolean
  locale: string
}

function TrackerTable({ days, hasHabits, locale }: TrackerTableProps) {
  const { t } = useTranslation()
  const empty = t('insights.trackers.notLogged')
  return (
    <details className="group">
      <summary className="min-h-touch cursor-pointer content-center text-sm font-semibold text-primary">
        {t('insights.trackers.showTable')}
      </summary>
      <div className="max-h-72 overflow-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <caption className="sr-only">{t('insights.trackers.tableLabel')}</caption>
          <thead className="sticky top-0 bg-paper text-muted">
            <tr>
              <th scope="col" className="py-1.5 pr-2 font-semibold">
                {t('insights.trackers.columns.date')}
              </th>
              <th scope="col" className="py-1.5 pr-2 font-semibold">
                {t('insights.trackers.water')}
              </th>
              <th scope="col" className="py-1.5 pr-2 font-semibold">
                {t('insights.trackers.mood')}
              </th>
              <th scope="col" className="py-1.5 pr-2 font-semibold">
                {t('insights.trackers.energy')}
              </th>
              <th scope="col" className="py-1.5 font-semibold">
                {t('insights.trackers.habits')}
              </th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date} className="border-t border-border-subtle">
                <th scope="row" className="whitespace-nowrap py-1.5 pr-2 font-semibold">
                  {formatCalendarDate(day.date, locale)}
                </th>
                <td className="py-1.5 pr-2">{day.water_glasses}</td>
                <td className="py-1.5 pr-2">
                  {day.mood ? t(`trackers.moods.${day.mood}`) : empty}
                </td>
                <td className="py-1.5 pr-2">{day.energy ?? empty}</td>
                <td className="py-1.5">{hasHabits ? day.habits_done : empty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
