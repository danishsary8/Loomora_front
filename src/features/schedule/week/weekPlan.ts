import type { ScheduleItem, Weekday } from '../types'

import { toLocalDate } from '@/lib/date'
import { weekdayOf } from '../occurrences'

/** The weekday number (0 = Monday) of a date. */
export function todayWeekday(date: Date = new Date(), zone?: string): Weekday {
  return weekdayOf(toLocalDate(date, zone))
}

/**
 * Local calendar `Date` (UTC midnight of that local date) for each weekday in the
 * current week ordered by `weekdays` (Monday-first or Sunday-first).
 */
export function weekDatesFor(
  weekdays: readonly Weekday[],
  date: Date = new Date(),
  zone?: string,
): Record<Weekday, Date> {
  const result = {} as Record<Weekday, Date>
  if (weekdays.length === 0) return result
  const local = toLocalDate(date, zone)
  const parts = local.split('-').map(Number)
  const [y, m, d] = parts
  if (
    parts.length !== 3 ||
    y === undefined ||
    m === undefined ||
    d === undefined ||
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d)
  ) {
    return result
  }
  const todayIndex = weekdays.indexOf(weekdayOf(local))
  weekdays.forEach((day, i) => {
    const offset = i - (todayIndex >= 0 ? todayIndex : 0)
    result[day] = new Date(Date.UTC(y, m - 1, d + offset))
  })
  return result
}

function byStart(a: ScheduleItem, b: ScheduleItem): number {
  return (
    a.start_time.localeCompare(b.start_time) ||
    a.end_time.localeCompare(b.end_time) ||
    a.id.localeCompare(b.id)
  )
}

/** The items that repeat on `day`, earliest first. */
export function itemsOnWeekday(items: readonly ScheduleItem[], day: Weekday): ScheduleItem[] {
  return items.filter((item) => item.days.includes(day)).sort(byStart)
}

/**
 * "Copy day to...": every item on `from` also repeats on the `to` days.
 * Returns only the items whose days change, with their new days.
 */
export function copyDayChanges(
  items: readonly ScheduleItem[],
  from: Weekday,
  to: readonly Weekday[],
): Array<{ id: string; days: Weekday[] }> {
  const targets = to.filter((day) => day !== from)
  return itemsOnWeekday(items, from).flatMap((item) => {
    const days = [...new Set([...item.days, ...targets])].sort((a, b) => a - b) as Weekday[]
    return days.length === item.days.length ? [] : [{ id: item.id, days }]
  })
}

const DAY_MINUTES = 24 * 60
/** Height of one hour in the desktop grid, in rem. Shared with the hour gutter. */
export const HOUR_ROW_REM = 3.5
/** A grid block's own padding: 3 px around it and 6 px above and below its text. */
const BLOCK_PADDING_REM = 1.125
/** The time line under the title, with its gap. */
const BLOCK_TIME_REM = 1.125
/** One title line: 13 px text at a 1.25 line height. */
const BLOCK_TITLE_LINE_REM = (13 * 1.25) / 16
const DEFAULT_FIRST_HOUR = 8
const DEFAULT_LAST_HOUR = 18

/** Minutes since midnight for an "HH:MM" wall time. */
export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

/** Start and end in minutes; an end at or before the start runs to midnight. */
export function spanOf(item: Pick<ScheduleItem, 'start_time' | 'end_time'>) {
  const start = minutesOf(item.start_time)
  const end = minutesOf(item.end_time)
  return { start, end: end > start ? end : DAY_MINUTES }
}

/**
 * Title lines that fit in a desktop grid block of `minutes` while its time stays visible.
 * 0 means the block is too short for both, so it uses the one-line layout.
 */
export function titleLinesFor(minutes: number): number {
  const room = (minutes / 60) * HOUR_ROW_REM - BLOCK_PADDING_REM - BLOCK_TIME_REM
  return Math.max(0, Math.floor(room / BLOCK_TITLE_LINE_REM))
}

/** Whole hours the week grid shows: 08:00 to 18:00, widened to fit every item. */
export function gridHours(items: readonly ScheduleItem[]): { first: number; last: number } {
  let first = DEFAULT_FIRST_HOUR
  let last = DEFAULT_LAST_HOUR
  for (const item of items) {
    const { start, end } = spanOf(item)
    first = Math.min(first, Math.floor(start / 60))
    last = Math.max(last, Math.ceil(end / 60))
  }
  return { first, last }
}

export interface PlacedItem {
  item: ScheduleItem
  /** Zero-based column inside its group of overlapping items. */
  lane: number
  /** Free minutes since the previous group of overlapping blocks. */
  gapBefore: number
  lanes: number
}

/** Puts overlapping items of one day side by side. Expects them earliest first. */
export function placeInLanes(items: readonly ScheduleItem[]): PlacedItem[] {
  const placed: PlacedItem[] = []
  let group: PlacedItem[] = []
  let laneEnds: number[] = []
  let groupEnd = -1

  const closeGroup = () => {
    for (const entry of group) entry.lanes = laneEnds.length
    group = []
    laneEnds = []
  }

  for (const item of items) {
    const { start, end } = spanOf(item)
    if (group.length > 0 && start >= groupEnd) closeGroup()
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start)
    if (lane < 0) lane = laneEnds.push(end) - 1
    else laneEnds[lane] = end
    const entry = {
      item,
      lane,
      lanes: 1,
      gapBefore: groupEnd < 0 ? 0 : Math.max(0, start - groupEnd),
    }
    group.push(entry)
    placed.push(entry)
    groupEnd = group.length === 1 ? end : Math.max(groupEnd, end)
  }
  closeGroup()
  return placed
}

/** Blocks and minutes planned across the week, counting each repeat day. */
export function weekTotals(items: readonly ScheduleItem[]): { blocks: number; minutes: number } {
  return items.reduce(
    (total, item) => {
      const { start, end } = spanOf(item)
      return {
        blocks: total.blocks + item.days.length,
        minutes: total.minutes + (end - start) * item.days.length,
      }
    },
    { blocks: 0, minutes: 0 },
  )
}
