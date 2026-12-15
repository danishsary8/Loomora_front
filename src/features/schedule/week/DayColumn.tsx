import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { CATEGORY_ICONS } from '@/components/ui/categoryIcons'
import { CopyIcon, PlusIcon } from '@/components/ui/icons'
import { cn } from '@/lib/cn'
import type { Category } from '@/styles/tokens'
import type { ScheduleItem, Weekday } from '../types'
import { HOUR_ROW_REM, placeInLanes, spanOf, titleLinesFor } from './weekPlan'

// Literal classes so Tailwind keeps them.
const ACCENT_TEXT: Record<Category, string> = {
  study: 'text-category-accent-study',
  work: 'text-category-accent-work',
  health: 'text-category-accent-health',
  life: 'text-category-accent-life',
  rest: 'text-category-accent-rest',
  other: 'text-category-accent-other',
}
const ACCENT_BG: Record<Category, string> = {
  study: 'bg-category-accent-study',
  work: 'bg-category-accent-work',
  health: 'bg-category-accent-health',
  life: 'bg-category-accent-life',
  rest: 'bg-category-accent-rest',
  other: 'bg-category-accent-other',
}
const ACCENT_BORDER: Record<Category, string> = {
  study: 'xl:border-l-category-accent-study',
  work: 'xl:border-l-category-accent-work',
  health: 'xl:border-l-category-accent-health',
  life: 'xl:border-l-category-accent-life',
  rest: 'xl:border-l-category-accent-rest',
  other: 'xl:border-l-category-accent-other',
}
const TONE_BG: Record<Category, string> = {
  study: 'bg-category-study',
  work: 'bg-category-work',
  health: 'bg-category-health',
  life: 'bg-category-life',
  rest: 'bg-category-rest',
  other: 'bg-category-other',
}

export interface DayColumnProps {
  day: Weekday
  items: readonly ScheduleItem[]
  formatTime: (time: string) => string
  formatDuration: (minutes: number) => string
  /** Short weekday and date for the desktop grid header, e.g. "Mon" and "23". */
  shortName: string
  dateNumber: string
  /** First hour the desktop grid shows. */
  firstHour: number
  /** Minutes since midnight now, on today's column only. */
  nowMinutes?: number
  isToday?: boolean
  /** Phone single-day mode: a bigger heading with Add block. */
  singleDay?: boolean
  className?: string
  onOpenItem: (item: ScheduleItem) => void
  onCopy: (day: Weekday) => void
  onAddItem: () => void
}

/**
 * One weekday of the fixed schedule. Below 1024 px: a timeline of its blocks.
 * From 1024 px: a column of the week grid, each block placed by its time.
 */
export function DayColumn({
  day,
  items,
  formatTime,
  formatDuration,
  shortName,
  dateNumber,
  firstHour,
  nowMinutes,
  isToday = false,
  singleDay = false,
  className,
  onOpenItem,
  onCopy,
  onAddItem,
}: DayColumnProps) {
  const { t } = useTranslation()
  const name = t(`weekdays.long.${day}`)
  const toRem = (minutes: number) => `${((minutes - firstHour * 60) / 60) * HOUR_ROW_REM}rem`

  return (
    <section
      aria-label={name}
      aria-current={isToday ? 'date' : undefined}
      className={cn(
        'flex min-w-0 flex-col gap-3 xl:gap-0 xl:border-l-hairline xl:border-border-subtle',
        'xl:relative',
        !singleDay &&
          'rounded-lg border-hairline border-border-subtle bg-paper p-3.5 shadow-soft-sm xl:rounded-none xl:border-y-0 xl:border-r-0 xl:p-0 xl:shadow-none',
        isToday && 'xl:bg-primary-soft/45',
        !isToday && 'xl:bg-transparent',
        className,
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 xl:h-[4.75rem] xl:flex-col xl:flex-nowrap xl:items-stretch xl:justify-center xl:gap-1 xl:border-b-hairline xl:border-border-subtle xl:px-2">
        <div className="flex min-w-0 flex-col gap-1 xl:gap-0.5">
          <h2 className="min-w-0 text-xl font-semibold tracking-tight text-ink xl:flex xl:items-center xl:gap-1.5 xl:text-sm">
            <span className="xl:sr-only">
              {singleDay ? t('week.dayRhythm', { day: name }) : name}
            </span>
            <span aria-hidden="true" className="hidden font-semibold text-muted xl:inline">
              {shortName}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'hidden size-8 place-items-center rounded-full text-base font-bold tabular-nums xl:grid',
                isToday ? 'bg-primary text-white' : 'text-ink',
              )}
            >
              {dateNumber}
            </span>
          </h2>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-xs font-medium tabular-nums text-muted">
              {t('week.itemCount', { count: items.length })}
            </p>
            {isToday && (
              <span className="rounded-full bg-primary px-2 text-xs font-semibold leading-5 text-white xl:sr-only">
                {t('week.today')}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 xl:absolute xl:right-1 xl:top-1">
          {items.length > 0 && (
            <button
              type="button"
              aria-label={t('copyDay.open', { day: name })}
              onClick={() => onCopy(day)}
              className="inline-flex min-h-touch items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted transition-colors duration-fast ease-elemental hover:bg-subtle hover:text-ink xl:size-9 xl:min-h-0 xl:justify-center xl:px-0"
            >
              <CopyIcon className="size-4" />
              <span className="xl:sr-only">{t('copyDay.button')}</span>
            </button>
          )}
          {singleDay && (
            <button
              type="button"
              onClick={onAddItem}
              className="inline-flex min-h-touch items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-white shadow-soft-sm transition-colors duration-fast ease-elemental hover:bg-primary-pressed xl:hidden"
            >
              <PlusIcon className="size-4" />
              {t('week.addBlock')}
            </button>
          )}
        </div>
      </header>

      {/* A container below xl, so large text drops the time rail and icon before the title. */}
      <div
        className={cn(
          'relative max-xl:[container-type:inline-size] xl:week-hour-lines xl:h-[var(--week-height)]',
          singleDay && items.length > 0 && 'pl-0.5',
        )}
      >
        {items.length === 0 ? (
          <EmptyDay singleDay={singleDay} onAddItem={onAddItem} />
        ) : (
          <ol className="flex flex-col xl:absolute xl:inset-0">
            {placeInLanes(items).map(({ item, lane, lanes }) => {
              const { start, end } = spanOf(item)
              const position = {
                '--top': toRem(start),
                '--height': `calc(${toRem(end)} - ${toRem(start)})`,
                '--left': `${(lane / lanes) * 100}%`,
                '--width': `${100 / lanes}%`,
              } as CSSProperties
              return (
                <li
                  key={item.id}
                  style={position}
                  className={cn(
                    'group/item relative flex gap-3 pb-3 last:pb-0 xl:absolute xl:left-[var(--left)] xl:top-[var(--top)] xl:h-[var(--height)] xl:w-[var(--width)] xl:p-[3px] xl:[container-type:inline-size]',
                    // A block squeezed by overlaps widens on hover or focus so its title can be read.
                    lanes > 1 &&
                      'xl:hover:z-10 xl:hover:min-w-[8rem] xl:focus-within:z-10 xl:focus-within:min-w-[8rem]',
                  )}
                >
                  <TimelineMarker
                    item={item}
                    duration={formatDuration(end - start)}
                    formatTime={formatTime}
                  />
                  <ItemCard
                    item={item}
                    formatTime={formatTime}
                    isNow={nowMinutes !== undefined && start <= nowMinutes && nowMinutes < end}
                    titleLines={titleLinesFor(end - start)}
                    onOpen={onOpenItem}
                  />
                </li>
              )
            })}
          </ol>
        )}
        {nowMinutes !== undefined && (
          <NowLine top={toRem(nowMinutes)} label={formatTime(minutesToTime(nowMinutes))} />
        )}
      </div>
    </section>
  )
}

function minutesToTime(minutes: number) {
  const hours = Math.floor(minutes / 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function EmptyDay({ singleDay, onAddItem }: { singleDay: boolean; onAddItem: () => void }) {
  const { t } = useTranslation()
  if (!singleDay) {
    return <p className="text-sm text-muted xl:sr-only">{t('week.nothingPlanned')}</p>
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border-hairline border-dashed border-border-control/50 px-4 py-8 text-center xl:sr-only">
      <p className="text-base font-semibold text-ink">{t('week.nothingPlanned')}</p>
      <p className="max-w-xs text-sm text-muted">{t('week.emptyDayHint')}</p>
      <button
        type="button"
        onClick={onAddItem}
        className="inline-flex min-h-touch items-center gap-1.5 rounded-full border-control border-border-control bg-paper px-4 text-sm font-semibold text-ink hover:bg-subtle"
      >
        <PlusIcon className="size-4" />
        {t('week.addBlock')}
      </button>
    </div>
  )
}

/** Phone timeline: start time and length beside a colored dot on a vertical line. */
function TimelineMarker({
  item,
  duration,
  formatTime,
}: {
  item: ScheduleItem
  duration: string
  formatTime: (time: string) => string
}) {
  return (
    <div
      aria-hidden="true"
      className="flex shrink-0 gap-3 xl:hidden [@container(max-width:15rem)]:hidden"
    >
      <div className="flex w-[4.25rem] flex-col items-end pt-3 tabular-nums">
        <span className="text-sm font-semibold text-ink">{formatTime(item.start_time)}</span>
        <span className="text-xs text-muted">{duration}</span>
      </div>
      <div className="relative flex w-3 justify-center">
        <span className="absolute -bottom-3 top-0 w-px bg-border-subtle group-last/item:bottom-0" />
        <span
          className={cn(
            'relative mt-[1.05rem] size-3 rounded-full ring-4 ring-canvas',
            ACCENT_BG[item.category],
          )}
        />
      </div>
    </div>
  )
}

interface ItemCardProps {
  item: ScheduleItem
  formatTime: (time: string) => string
  isNow: boolean
  /** Title lines that fit in the desktop grid; 0 gives the one-line layout. */
  titleLines: number
  onOpen: (item: ScheduleItem) => void
}

function ItemCard({ item, formatTime, isNow, titleLines, onOpen }: ItemCardProps) {
  const { t } = useTranslation()
  const short = titleLines === 0
  const times = { start: formatTime(item.start_time), end: formatTime(item.end_time) }
  const category = t(`categories.${item.category}`)
  const Icon = CATEGORY_ICONS[item.category]
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      aria-label={t(isNow ? 'week.editItemNow' : 'week.editItemWithCategory', {
        title: item.title,
        ...times,
        category,
      })}
      className={cn(
        'flex min-h-touch min-w-0 flex-1 items-center gap-3 rounded-[16px] border-hairline border-ink/10 p-3 text-left text-ink shadow-soft-sm',
        'transition-[box-shadow,transform] duration-fast ease-elemental hover:shadow-soft-md active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100',
        'xl:h-full xl:min-h-0 xl:items-start xl:gap-0 xl:overflow-hidden xl:rounded-[10px] xl:border-l-[3px] xl:px-2 xl:py-1.5',
        // In a narrow lane, cut the text short on one line instead of breaking every letter.
        'xl:[@container(max-width:6rem)]:px-1 xl:[@container(max-width:6rem)]:[&_span]:truncate',
        short && 'xl:items-center xl:py-0',
        TONE_BG[item.category],
        ACCENT_BORDER[item.category],
        isNow && 'ring-2 ring-primary ring-offset-1 ring-offset-canvas',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-[12px] bg-paper/85 xl:hidden [@container(max-width:10rem)]:hidden',
          ACCENT_TEXT[item.category],
        )}
      >
        <Icon className="size-5" />
      </span>
      <span
        className={cn(
          'flex min-w-0 flex-1 flex-col gap-0.5',
          short && 'xl:flex-row-reverse xl:items-baseline xl:justify-end xl:gap-1.5',
        )}
      >
        <span className="flex min-w-0 items-start justify-between gap-2">
          <span
            className={cn(
              'min-w-0 text-[0.9375rem] font-semibold leading-snug [overflow-wrap:anywhere] xl:hyphens-auto xl:text-[0.8125rem] xl:leading-tight xl:[overflow-wrap:break-word]',
              short ? 'xl:truncate' : 'xl:line-clamp-[var(--title-lines)]',
            )}
            style={{ '--title-lines': titleLines } as CSSProperties}
          >
            {item.title}
          </span>
          {isNow && ' '}
          {isNow && (
            <span className="shrink-0 rounded-full bg-primary px-2 text-[0.6875rem] font-bold leading-5 text-white">
              {t('week.now')}
            </span>
          )}
        </span>
        {/* A space keeps the title and time apart in the visible text the name is checked against. */}{' '}
        <span
          aria-hidden="true"
          className={cn(
            'text-xs font-medium tabular-nums text-ink/75 xl:shrink-0 xl:text-[0.6875rem]',
            short && 'xl:hidden',
          )}
        >
          {t('week.timeRange', times)}
          <span className="xl:hidden">{t('week.itemCategory', { category })}</span>
        </span>
        {short && (
          <span
            aria-hidden="true"
            className="hidden shrink-0 text-[0.6875rem] font-medium tabular-nums text-ink/75 xl:inline"
          >
            {times.start}
          </span>
        )}
      </span>
    </button>
  )
}

function NowLine({ top, label }: { top: string; label: string }) {
  const { t } = useTranslation()
  return (
    <div
      role="img"
      aria-label={`${t('week.nowLine')}: ${label}`}
      style={{ '--now': top } as CSSProperties}
      className="pointer-events-none absolute inset-x-0 top-[var(--now)] z-10 hidden xl:block"
    >
      <span className="absolute -left-1 -top-[5px] size-2.5 rounded-full bg-danger" />
      <span className="block h-0.5 bg-danger" />
    </div>
  )
}
