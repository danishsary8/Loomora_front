import { useCallback, useMemo, useState, type CSSProperties } from 'react'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { useTranslation } from 'react-i18next'
import { PlusIcon } from '@/components/ui/icons'
import { AppPageHeader } from '@/components/page'
import { EmptyState, ErrorState, LoadingState } from '@/components/states'
import { Button, SegmentedControl } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/useNow'
import { formatWallTime, orderedWeekdays } from '@/lib/time/time'
import { useTimePreferences } from '@/lib/time/useTimePreferences'
import { DayToggle } from '../DayToggle'
import { ScheduleItemSheet, type ScheduleTarget } from '../ScheduleItemSheet'
import type { ScheduleItem, Weekday } from '../types'
import { UndoDeleteToast } from '../UndoDeleteToast'
import { useScheduleItems } from '../useSchedule'
import { useUndoableDelete } from '../useUndoableDelete'
import { CopiedDayToast, CopyDaySheet, type CopiedDay } from './CopyDaySheet'
import { DayColumn } from './DayColumn'
import { useHorizontalOverflow } from './useHorizontalOverflow'
import {
  gridHours,
  HOUR_ROW_REM,
  itemsOnWeekday,
  minutesOf,
  todayWeekday,
  weekDatesFor,
  weekTotals,
} from './weekPlan'

type WeekView = 'day' | 'week'

/** S6 Week: the fixed schedule. Phone: one day at a time or an overview; 768 px and up: 7 columns. */
export function WeekPage() {
  const generation = useSession((state) => state.generation)
  return <WeekSchedule key={generation} />
}

function WeekSchedule() {
  const { t, i18n } = useTranslation()
  const { values } = useTimePreferences()
  const weekdays = useMemo(() => orderedWeekdays(values.week_starts_on), [values.week_starts_on])
  const formatTime = (time: string) => formatWallTime(time, values.time_format, i18n.language)
  const zone = useSession((state) => state.user?.timezone)
  const items = useScheduleItems()
  const del = useUndoableDelete()
  const now = useNow()
  const today = todayWeekday(now, zone)
  const todayDateKey = toLocalDate(now, zone)
  const weekDates = useMemo(
    () => weekDatesFor(weekdays, new Date(`${todayDateKey}T12:00:00Z`), 'UTC'),
    [weekdays, todayDateKey],
  )
  const shortDayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { weekday: 'short', timeZone: 'UTC' }),
    [i18n.language],
  )
  const hoursFmt = useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: 'unit',
        unit: 'hour',
        unitDisplay: 'narrow',
        maximumFractionDigits: 1,
      }),
    [i18n.language],
  )
  const minutesFmt = useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: 'unit',
        unit: 'minute',
        unitDisplay: 'narrow',
      }),
    [i18n.language],
  )
  const formatDuration = (minutes: number) =>
    minutes < 60 ? minutesFmt.format(minutes) : hoursFmt.format(minutes / 60)
  const dayNumFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: 'numeric', timeZone: 'UTC' }),
    [i18n.language],
  )
  const weekRangeLabel = useMemo(() => {
    const firstDay = weekdays[0]
    const lastDay = weekdays[weekdays.length - 1]
    if (firstDay === undefined || lastDay === undefined) return ''
    const firstDate = weekDates[firstDay]
    const lastDate = weekDates[lastDay]
    if (!firstDate || !lastDate) return ''
    return new Intl.DateTimeFormat(i18n.language, {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).formatRange(firstDate, lastDate)
  }, [i18n.language, weekdays, weekDates])
  const [selected, setSelected] = useState<Weekday>(today)
  const [view, setView] = useState<WeekView>('day')
  const overview = view === 'week'
  const [target, setTarget] = useState<ScheduleTarget | null>(null)
  const [copyFrom, setCopyFrom] = useState<Weekday | null>(null)
  const [copied, setCopied] = useState<CopiedDay | null>(null)
  const clearCopied = useCallback(() => setCopied(null), [])
  const [columns, setColumns] = useState<HTMLDivElement | null>(null)
  const scrollable = useHorizontalOverflow(columns)

  const list = (items.data ?? []).filter((item) => !del.isDeleting(item.id))
  const hours = gridHours(list)
  const totals = weekTotals(list)
  const nowMinutes = minutesOf(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: zone,
    }).format(now),
  )
  const nowInGrid = nowMinutes >= hours.first * 60 && nowMinutes < hours.last * 60
  const gridStyle = {
    '--week-row': `${HOUR_ROW_REM}rem`,
    '--week-height': `${(hours.last - hours.first) * HOUR_ROW_REM}rem`,
  } as CSSProperties
  const openAdd = () => setTarget({ type: 'create' })
  const openItem = (item: ScheduleItem) => setTarget({ type: 'item', item })

  return (
    <div className="flex flex-col gap-5">
      <AppPageHeader
        title={t('pages.week.title')}
        headline={t('pages.week.headline')}
        subtitle={t('week.subtitle')}
      />

      {items.isPending ? (
        <LoadingState />
      ) : items.isLoadingError ? (
        <ErrorState onRetry={() => void items.refetch()} />
      ) : list.length === 0 && !del.pending ? (
        <EmptyState
          title={t('week.emptyTitle')}
          message={t('week.emptyMessage')}
          actions={
            <Button size="lg" fullWidth onClick={openAdd}>
              {t('today.addToSchedule')}
            </Button>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary px-5 py-4 text-white">
            <div className="flex min-w-0 flex-col">
              <p className="text-base font-semibold tabular-nums text-white">{weekRangeLabel}</p>
              <p className="text-sm text-white/90">
                {t('week.blockCount', { count: totals.blocks })},{' '}
                {t('week.planned', { hours: formatDuration(totals.minutes) })}
              </p>
            </div>
            <Button
              variant="accent"
              aria-label={t('week.addItem')}
              className="size-11 shrink-0 !rounded-full !p-0"
              onClick={openAdd}
            >
              <PlusIcon className="size-6 shrink-0" />
            </Button>
          </div>
          <div className="flex flex-col gap-3 xl:hidden">
            <div
              role="group"
              aria-label={t('week.dayStrip')}
              className={
                overview
                  ? 'hidden'
                  : 'grid grid-cols-7 gap-1 rounded-[20px] border-hairline border-border-subtle bg-paper p-1.5 shadow-soft-sm'
              }
            >
              {weekdays.map((day) => (
                <DayToggle
                  key={day}
                  label={t(`weekdays.long.${day}`)}
                  text={t(`weekdays.short.${day}`)}
                  dayNumber={dayNumFmt.format(weekDates[day])}
                  selected={day === selected}
                  current={day === today}
                  marked={itemsOnWeekday(list, day).length > 0}
                  variant="strip"
                  onClick={() => setSelected(day)}
                />
              ))}
            </div>
            <SegmentedControl
              label={t('week.viewMode')}
              options={[
                { value: 'day', label: t('week.singleDay') },
                { value: 'week', label: t('week.overview') },
              ]}
              value={view}
              onChange={setView}
            />
          </div>

          <div>
            {/* 1024 px and up: a time grid; 7 columns that scroll inside this box if they do not fit. */}
            <div
              ref={setColumns}
              style={gridStyle}
              // Chromium leaves a partly visible control cut off at the scroller edge on Tab.
              onFocus={(event) => {
                if (scrollable && event.target !== event.currentTarget) {
                  event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                }
              }}
              {...(scrollable && {
                role: 'region',
                'aria-label': t('week.columns'),
                tabIndex: 0,
              })}
              className={cn(
                'flex flex-col gap-4 xl:grid xl:grid-cols-[3.5rem_repeat(7,minmax(6.5rem,1fr))] xl:gap-0 xl:overflow-x-auto xl:overscroll-x-contain xl:rounded-lg xl:border-hairline xl:border-border-subtle xl:bg-paper xl:shadow-soft-sm',
                overview && 'md:grid md:grid-cols-2 md:items-start',
              )}
            >
              <HourGutter first={hours.first} last={hours.last} formatTime={formatTime} />
              {weekdays.map((day) => (
                <DayColumn
                  key={day}
                  day={day}
                  items={itemsOnWeekday(list, day)}
                  formatTime={formatTime}
                  formatDuration={formatDuration}
                  shortName={shortDayFmt.format(weekDates[day])}
                  dateNumber={dayNumFmt.format(weekDates[day])}
                  firstHour={hours.first}
                  nowMinutes={day === today && nowInGrid ? nowMinutes : undefined}
                  isToday={day === today}
                  singleDay={!overview}
                  className={overview || day === selected ? undefined : 'hidden xl:flex'}
                  onOpenItem={openItem}
                  onCopy={setCopyFrom}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {target && (
        <ScheduleItemSheet
          open
          target={target}
          onClose={() => setTarget((current) => (current === target ? null : current))}
          onDelete={del.request}
        />
      )}
      <CopyDaySheet
        from={copyFrom}
        items={list}
        onClose={() => setCopyFrom(null)}
        onCopied={setCopied}
      />
      <CopiedDayToast copy={copied} onDone={clearCopied} />
      <UndoDeleteToast pending={del.pending} onUndo={del.undo} error={del.error} />
    </div>
  )
}

/** Hour labels down the left of the desktop grid. */
function HourGutter({
  first,
  last,
  formatTime,
}: {
  first: number
  last: number
  formatTime: (time: string) => string
}) {
  const hours = Array.from({ length: last - first }, (_, index) => first + index)
  return (
    <div aria-hidden="true" className="hidden xl:block">
      <div className="h-[4.75rem] border-b-hairline border-border-subtle" />
      <div className="relative h-[var(--week-height)]">
        {hours.map((hour, index) => (
          <span
            key={hour}
            style={{ top: `${index * HOUR_ROW_REM}rem` }}
            className="absolute right-2 -translate-y-1/2 text-[0.6875rem] font-medium tabular-nums text-muted first:translate-y-0.5"
          >
            {formatTime(`${String(hour).padStart(2, '0')}:00`)}
          </span>
        ))}
      </div>
    </div>
  )
}
