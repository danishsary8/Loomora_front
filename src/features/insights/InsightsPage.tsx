import { Garden } from './Garden'
import { CATEGORY_TONES } from '@/components/ui/categoryTones'
import type { Category } from '@/styles/tokens'
import { m, useReducedMotion } from 'framer-motion'
import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppPageHeader } from '@/components/page'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { Button, Card, SegmentedControl } from '@/components/ui'
import {
  CheckIcon,
  ChevronRightIcon,
  FocusIcon,
  NotesIcon,
  SparkleIcon,
  StreakIcon,
} from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import { useStreak } from '@/features/streak/useStreak'
import { useNow } from '@/lib/useNow'
import type { LocalDate } from '@/features/todos/types'
import { errorMessageKey, useSession, type StatsDayRow, type StatsSummary } from '@/lib/api'
import { addDaysLocalDate, daysBetweenLocalDates, toLocalDate } from '@/lib/date'
import { useTimePreferences } from '@/lib/time/useTimePreferences'
import { useOnlineStatus } from '@/lib/useOnlineStatus'
import { CountUp } from '@/components/reactbits/CountUp'
import { progressDrawTransition } from '@/styles/motion'
import { CompletionRhythmCard } from './CompletionRhythmCard'
import { formatCalendarDate } from './formatCalendarDate'
import { dayActivityScore } from './completionRhythm'
import { isEmptyStatsSummary, weekBoundsForDate } from './computeStatsSummary'
import { StreakHistoryCard } from './StreakHistoryCard'
import { TrackersHistoryCard } from './TrackersHistoryCard'
import { useStatsSummary } from './useStatsSummary'

type RangePreset = 'week' | 'last7' | 'last30' | 'last90'

function formatDurationMs(ms: number, locale: string): string {
  const totalMinutes = Math.floor(ms / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  const seconds = Math.floor((ms % 60_000) / 1000)
  const unit = (u: 'hour' | 'minute' | 'second', v: number) =>
    new Intl.NumberFormat(locale, { style: 'unit', unit: u, unitDisplay: 'short' }).format(v)
  if (hours > 0 && minutes > 0) return `${unit('hour', hours)} ${unit('minute', minutes)}`
  if (hours > 0) return unit('hour', hours)
  if (minutes > 0) return unit('minute', minutes)
  if (seconds > 0) return unit('second', seconds)
  return unit('minute', 0)
}

function formatMinutes(minutes: number, locale: string): string {
  return formatDurationMs(minutes * 60_000, locale)
}

function formatWeekdayShort(date: LocalDate, locale: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(Date.UTC(y, m - 1, d)))
}

function isActiveDay(day: StatsDayRow): boolean {
  return day.focus_ms > 0 || day.todos_done > 0 || day.blocks_checked > 0
}

/** R4 Insights dashboard: analytics, Completion Rhythm chart, Weekly Recap, and Plan vs Reality. */
export function InsightsPage() {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage ?? 'en'
  const now = useNow()
  const [preset, setPreset] = useState<RangePreset>('week')
  const [weekOffset, setWeekOffset] = useState(0)

  const signedIn = useSession((s) => s.token !== null)
  const timezone = useSession((s) => (s.token ? s.user?.timezone : undefined))
  const online = useOnlineStatus()
  const { values: preferences } = useTimePreferences()

  const today = toLocalDate(now, timezone)

  const range = useMemo(() => {
    if (preset === 'week') {
      const anchor = addDaysLocalDate(today, weekOffset * 7)
      return weekBoundsForDate(anchor, preferences.week_starts_on)
    }
    const spanDays = preset === 'last7' ? 7 : preset === 'last30' ? 30 : 90
    return {
      from: addDaysLocalDate(today, -(spanDays - 1)),
      to: today,
    }
  }, [preset, today, weekOffset, preferences.week_starts_on])

  const stats = useStatsSummary(range.from, range.to, today)
  const streak = useStreak(today)

  const rangeOptions = [
    { value: 'week' as const, label: t('insights.ranges.week') },
    { value: 'last7' as const, label: t('insights.ranges.last7') },
    { value: 'last30' as const, label: t('insights.ranges.last30') },
    { value: 'last90' as const, label: t('insights.ranges.last90') },
  ]

  const rangeLabel = `${formatCalendarDate(range.from, locale)} – ${formatCalendarDate(range.to, locale, true)}`
  const isOfflineAccountWithoutData = signedIn && !online && !stats.data

  return (
    <div className="flex flex-col gap-5 pb-4">
      <AppPageHeader
        title={t('pages.insights.title')}
        headline={t('pages.insights.headline')}
        subtitle={t('insights.subtitle')}
      />

      <section aria-label={t('insights.rangeLabel')} className="flex flex-col gap-3">
        <SegmentedControl
          label={t('insights.rangeLabel')}
          options={rangeOptions}
          value={preset}
          onChange={(next) => {
            setPreset(next)
            if (next === 'week') setWeekOffset(0)
          }}
          className="flex-wrap"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold tabular-nums text-ink">{rangeLabel}</p>
          {preset === 'week' && (
            <div
              role="group"
              aria-label={t('insights.weekNav.label')}
              className="flex flex-wrap items-center gap-2"
            >
              <Button
                variant="secondary"
                size="md"
                onClick={() => setWeekOffset((current) => current - 1)}
              >
                {t('insights.weekNav.previous')}
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={weekOffset >= 0}
                onClick={() => setWeekOffset((current) => Math.min(0, current + 1))}
              >
                {t('insights.weekNav.next')}
              </Button>
            </div>
          )}
        </div>
      </section>

      {isOfflineAccountWithoutData ? (
        <Card className="border-warning/30 bg-warning-surface">
          <div className="flex flex-col gap-2">
            <h2 className="font-heading text-lg font-semibold text-ink">
              {t('insights.offlineTitle')}
            </h2>
            <p className="text-sm text-muted">{t('insights.offlineBody')}</p>
            <div>
              <Button variant="secondary" size="md" onClick={() => void stats.refetch()}>
                {t('common.retry')}
              </Button>
            </div>
          </div>
        </Card>
      ) : stats.isPending ? (
        <LoadingState variant="summary" />
      ) : stats.isLoadingError ? (
        <ErrorState
          message={t(errorMessageKey(stats.error))}
          onRetry={() => void stats.refetch()}
        />
      ) : isEmptyStatsSummary(stats.data) ? (
        <EmptyState title={t('insights.emptyTitle')} message={t('insights.emptyBody')} />
      ) : (
        <div className="flex flex-col gap-5">
          {preset === 'week' && (
            <WeeklyRecapCard
              summary={stats.data}
              from={range.from}
              to={range.to}
              today={today}
              locale={locale}
            />
          )}
          {preset === 'week' && <Garden key={range.from} summary={stats.data} />}
          <OverviewSection
            summary={stats.data}
            streakCount={streak.data?.count}
            longestStreak={streak.data?.longest}
            locale={locale}
          />
          <div className="grid min-w-0 gap-5 lg:grid-cols-2 lg:items-start">
            <CompletionRhythmCard summary={stats.data} locale={locale} />
            <PlanVsRealityCard summary={stats.data} locale={locale} />
          </div>
          <DailyTrendsCard summary={stats.data} locale={locale} />
        </div>
      )}
      <TrackersHistoryCard from={range.from} to={range.to} today={today} locale={locale} />
      {stats.isSuccess && <StreakHistoryCard summary={stats.data} today={today} locale={locale} />}
      <ExploreLinks />
    </div>
  )
}

const EXPLORE = [
  { to: '/focus#focus-history', label: 'openHistory', hint: 'openHistoryHint', Icon: FocusIcon },
  { to: '/notes', label: 'openNotes', hint: 'openNotesHint', Icon: NotesIcon },
] as const

/** Insights hands off to the screens that explain the numbers. */
function ExploreLinks() {
  const { t } = useTranslation()
  return (
    <nav aria-label={t('insights.exploreLabel')} className="grid gap-3 lg:grid-cols-2">
      {EXPLORE.map(({ to, label, hint, Icon }) => (
        <Link
          key={to}
          to={to}
          className="flex min-h-touch min-w-0 items-center gap-3 rounded-lg border-hairline border-border-subtle bg-paper p-4 shadow-soft-sm transition-shadow duration-fast ease-elemental hover:shadow-soft-md"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-soft text-primary">
            <Icon className="h-icon-md w-icon-md" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
            <span className="font-semibold text-ink">{t(`insights.${label}`)}</span>
            <span className="text-sm text-muted">{t(`insights.${hint}`)}</span>
          </span>
          <ChevronRightIcon className="h-icon-sm w-icon-sm shrink-0 text-muted" />
        </Link>
      ))}
    </nav>
  )
}

const formatPercent = (value: number) => `${Math.round(value)}%`

function OverviewSection({
  summary,
  streakCount,
  longestStreak,
  locale,
}: {
  summary: StatsSummary
  streakCount?: number
  longestStreak?: number
  locale: string
}) {
  const { t } = useTranslation()
  const { totals } = summary
  const completionPct =
    totals.todos_due > 0
      ? Math.min(100, Math.round((totals.todos_done / totals.todos_due) * 100))
      : totals.todos_done > 0
        ? 100
        : 0

  return (
    <section
      aria-label={t('insights.overviewLabel')}
      className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-3 md:gap-4"
    >
      <MetricTile
        tone="health"
        Icon={CheckIcon}
        label={t('insights.metrics.completed')}
        value={<CountUp to={completionPct} format={formatPercent} />}
        detail={t('insights.metrics.todosDue', { count: totals.todos_due })}
      />
      <MetricTile
        tone="study"
        Icon={FocusIcon}
        label={t('insights.metrics.focusTime')}
        value={formatDurationMs(totals.focus_ms, locale)}
        detail={t('insights.metrics.sessions', { count: totals.sessions })}
      />
      <MetricTile
        tone="life"
        Icon={StreakIcon}
        label={t('insights.metrics.currentStreak')}
        value={
          streakCount !== undefined ? t('insights.metrics.streakDays', { count: streakCount }) : '—'
        }
        detail={
          longestStreak !== undefined
            ? t('insights.metrics.longestStreak', { count: longestStreak })
            : undefined
        }
      />
    </section>
  )
}

function WeeklyRecapCard({
  summary,
  from,
  to,
  today,
  locale,
}: {
  summary: StatsSummary
  from: LocalDate
  to: LocalDate
  today: LocalDate
  locale: string
}) {
  const { t } = useTranslation()
  const isPartialWeek = today >= from && today < to
  const elapsedDays = isPartialWeek ? daysBetweenLocalDates(today, from) + 1 : summary.days.length
  const activeDays = summary.days.filter(isActiveDay)
  const bestDay = activeDays.reduce<StatsDayRow | null>((best, day) => {
    if (!best) return day
    return dayActivityScore(day) > dayActivityScore(best) ? day : best
  }, null)

  return (
    <Card className="bg-primary text-white shadow-soft-md">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-warning-surface text-warning"
        >
          <SparkleIcon className="h-icon-md w-icon-md" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-white">
              {t('insights.recap.title')}
            </h2>
            {isPartialWeek && (
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
                {t('insights.weekNav.inProgress')}
              </span>
            )}
          </div>
          <p className="text-lg font-semibold tracking-tight">
            {t('insights.recap.summary', {
              count: summary.totals.todos_done,
              duration: formatDurationMs(summary.totals.focus_ms, locale),
            })}
          </p>
          {isPartialWeek && (
            <p className="text-sm text-white/85">
              {t('insights.recap.partialNote', { elapsed: elapsedDays })}
            </p>
          )}
          <p className="text-sm font-medium tabular-nums text-white">
            {t('insights.recap.activeDays', { active: activeDays.length, total: elapsedDays })}
          </p>
          {bestDay ? (
            <p className="text-sm text-white/85">
              {t('insights.recap.bestDay', {
                day: formatWeekdayShort(bestDay.local_date, locale),
              })}
            </p>
          ) : (
            <p className="text-sm text-white/85">{t('insights.recap.empty')}</p>
          )}
        </div>
      </div>
    </Card>
  )
}

function PlanVsRealityCard({ summary, locale }: { summary: StatsSummary; locale: string }) {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const reduced = Boolean(reduceMotion)
  const drawTransition = progressDrawTransition(reduced)
  const { totals, by_mode: byMode } = summary
  const tasksShare =
    totals.todos_due > 0
      ? Math.min(100, Math.round((totals.todos_done / totals.todos_due) * 100))
      : totals.todos_done > 0
        ? 100
        : 0
  const linkedShare =
    totals.focus_ms > 0 ? Math.round((totals.focus_ms_linked / totals.focus_ms) * 100) : 0

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="font-heading text-lg font-semibold text-ink">
            {t('insights.planVsReality.title')}
          </h2>
          <p className="text-sm text-muted">{t('insights.planVsReality.subtitle')}</p>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-ink">
                {t('insights.planVsReality.todosLabel')}
              </span>
              <span className="font-semibold tabular-nums text-ink">
                {t('insights.planVsReality.todosValue', {
                  done: totals.todos_done,
                  due: totals.todos_due,
                })}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-subtle" aria-hidden="true">
              <m.div
                className="h-full rounded-full bg-primary"
                initial={reduced ? false : { width: 0 }}
                animate={{ width: `${tasksShare}%` }}
                transition={drawTransition}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-ink">
                {t('insights.planVsReality.focusAttributionLabel')}
              </span>
              <span className="font-semibold tabular-nums text-ink">
                {t('insights.planVsReality.scheduleValue', {
                  checked: totals.blocks_checked,
                  planned: formatMinutes(totals.planned_block_minutes, locale),
                })}
              </span>
            </div>
            {totals.focus_ms > 0 ? (
              <>
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full bg-subtle"
                  aria-hidden="true"
                >
                  <m.div
                    className="h-full rounded-full bg-primary-light"
                    initial={reduced ? false : { width: 0 }}
                    animate={{ width: `${linkedShare}%` }}
                    transition={drawTransition}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-sm tabular-nums text-muted">
                  <span>
                    {t('insights.planVsReality.linkedFocus', {
                      time: formatDurationMs(totals.focus_ms_linked, locale),
                    })}
                  </span>
                  <span>
                    {t('insights.planVsReality.unplannedFocus', {
                      time: formatDurationMs(totals.focus_ms_unplanned, locale),
                    })}
                  </span>
                </div>
                <div className="flex flex-wrap justify-between gap-2 border-t border-border-subtle pt-2 text-xs tabular-nums text-muted">
                  <span>
                    {t('insights.planVsReality.countdown', {
                      time: formatDurationMs(byMode.countdown, locale),
                    })}
                  </span>
                  <span>
                    {t('insights.planVsReality.stopwatch', {
                      time: formatDurationMs(byMode.stopwatch, locale),
                    })}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted">{t('insights.planVsReality.noFocus')}</p>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

function DailyTrendsCard({ summary, locale }: { summary: StatsSummary; locale: string }) {
  const { t } = useTranslation()
  const compactMode = summary.days.length > 14
  const rows = compactMode ? summary.days.filter(isActiveDay) : summary.days
  const maxFocus = rows.reduce((max, day) => Math.max(max, day.focus_ms), 0)

  return (
    <Card>
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-ink">
            {t('insights.trends.title')}
          </h2>
          <p className="text-sm text-muted">{t('insights.trends.subtitle')}</p>
          {compactMode && (
            <p className="mt-0.5 text-xs tabular-nums text-muted">
              {t('insights.trends.showingActiveOnly', {
                count: rows.length,
                total: summary.days.length,
              })}
            </p>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="text-sm text-muted">{t('insights.trends.noActiveDays')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {rows.map((day) => {
              const widthPct = maxFocus > 0 ? Math.round((day.focus_ms / maxFocus) * 100) : 0
              return (
                <li key={day.local_date} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-ink">
                      {formatWeekdayShort(day.local_date, locale)}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-muted [&>span]:rounded-full [&>span]:bg-subtle [&>span]:px-2 [&>span]:py-0.5">
                      <span>
                        {t('insights.trends.focus', {
                          time: formatDurationMs(day.focus_ms, locale),
                        })}
                      </span>
                      <span>{t('insights.trends.todos', { count: day.todos_done })}</span>
                      <span>{t('insights.trends.blocks', { count: day.blocks_checked })}</span>
                    </div>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-subtle"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary-light to-primary transition-[width] duration-slow ease-elemental motion-reduce:transition-none"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Card>
  )
}

/** Concept v3 KPI tile: tinted surface, colored icon badge, value, and sentence-case label. */
function MetricTile({
  tone,
  Icon,
  label,
  value,
  detail,
}: {
  tone: Category
  Icon: ComponentType<{ className?: string }>
  label: string
  value: ReactNode
  detail?: string
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-lg border-hairline border-ink/10 p-3.5 text-ink shadow-soft-sm sm:p-4',
        CATEGORY_TONES[tone].surface,
      )}
    >
      <div className="flex min-w-0 flex-col items-start gap-1.5 min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-2">
        <span
          aria-hidden="true"
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full bg-paper/90 shadow-soft-sm',
            CATEGORY_TONES[tone].icon,
          )}
        >
          <Icon className="h-icon-sm w-icon-sm" />
        </span>
        <p className="min-w-0 break-words text-xs font-semibold leading-tight">{label}</p>
      </div>
      <p className="font-heading text-xl font-bold tabular-nums leading-none tracking-tight sm:text-2xl [overflow-wrap:anywhere]">
        {value}
      </p>
      {detail && (
        <p className="text-[0.6875rem] font-medium tabular-nums text-ink/75 [overflow-wrap:anywhere]">
          {detail}
        </p>
      )}
    </div>
  )
}
