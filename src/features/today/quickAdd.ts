import { addDaysLocalDate } from '@/lib/date'
import { weekdayOf } from '@/features/schedule/occurrences'
import type { TimeOfDay, Weekday } from '@/features/schedule/types'
import type { LocalDate, RepeatRule } from '@/features/todos/types'

/** What a quick-add line asks for. Nothing is saved: the result only fills a sheet. */
export type QuickAddDraft =
  | {
      kind: 'schedule'
      title: string
      start_time: TimeOfDay
      end_time: TimeOfDay
      days: Weekday[]
    }
  | { kind: 'todo'; title: string; due_date: LocalDate; repeat: RepeatRule | null }

const ALL_DAYS: Weekday[] = [0, 1, 2, 3, 4, 5, 6]
const DAY_NAMES = [
  'mon(?:day)?',
  'tue(?:s|sday)?',
  'wed(?:nesday)?',
  'thu(?:rsday|rs|r)?',
  'fri(?:day)?',
  'sat(?:urday)?',
  'sun(?:day)?',
]
const DAY = `(?:${DAY_NAMES.join('|')})`
const DAY_PATTERNS = DAY_NAMES.map((name) => new RegExp(`^${name}$`, 'i'))
const TIME = String.raw`(\d{1,2})(?::(\d{2}))?\s*(am|pm)?`

const DAY_GROUPS: [RegExp, Weekday[]][] = [
  [/\b(?:daily|every\s?day)\b/gi, ALL_DAYS],
  [/\bweekdays\b/gi, [0, 1, 2, 3, 4]],
  [/\bweekends?\b/gi, [5, 6]],
]
const DAY_RANGE = new RegExp(`\\b(${DAY})\\s*(?:-|–|to)\\s*(${DAY})\\b`, 'gi')
const SINGLE_DAY = new RegExp(`\\b(${DAY})\\b(?:\\s*(?:,|&|\\band\\b)\\s*(?=${DAY}\\b))?`, 'gi')
const TIME_RANGE = new RegExp(`\\b${TIME}\\s*(?:-|–|to)\\s*${TIME}(?![\\w:])`, 'gi')
const SINGLE_TIME = new RegExp(`\\b${TIME}(?![\\w:])`, 'gi')
const RELATIVE_DATE = /\b(today|tomorrow)\b/i
const LAST_MINUTE = 23 * 60 + 59
/** Marks where a time or day was taken out, so the words that led into it can go too. */
const GAP = ' \uE000 '
const LEAD_IN = /\b(?:at|on|every|by|from)\s*(?=\uE000)/gi
const JOIN = /\uE000\s*(?:and|&|,)\s*(?=\uE000)/gi

/** Reads "Gym 6pm Mon-Fri" or "Call mom tomorrow"; returns null when no title is left. */
export function parseQuickAdd(text: string, today: LocalDate): QuickAddDraft | null {
  const { rest: afterDays, days, everyDay } = takeDays(text)
  const time = days.length > 0 ? takeTime(afterDays) : null

  if (time) {
    const title = cleanTitle(time.rest)
    return title ? { kind: 'schedule', title, ...time.range, days } : null
  }

  const relative = afterDays.match(RELATIVE_DATE)
  const title = cleanTitle(relative ? afterDays.replace(RELATIVE_DATE, GAP) : afterDays)
  if (!title) return null

  const offset = relative?.[1]?.toLowerCase() === 'tomorrow' ? 1 : 0
  return {
    kind: 'todo',
    title,
    due_date: relative ? addDaysLocalDate(today, offset) : nextOccurrence(today, days),
    repeat: todoRepeat(days, everyDay),
  }
}

function takeDays(text: string) {
  const found = new Set<Weekday>()
  let everyDay = false
  let rest = text
  for (const [pattern, days] of DAY_GROUPS) {
    rest = rest.replace(pattern, () => {
      days.forEach((day) => found.add(day))
      if (days.length === 7) everyDay = true
      return GAP
    })
  }
  rest = rest.replace(DAY_RANGE, (_, from: string, to: string) => {
    daySpan(dayIndex(from), dayIndex(to)).forEach((day) => found.add(day))
    return GAP
  })
  rest = rest.replace(SINGLE_DAY, (_, name: string) => {
    found.add(dayIndex(name))
    return GAP
  })
  return { rest, days: [...found].sort((a, b) => a - b), everyDay }
}

function dayIndex(name: string): Weekday {
  return DAY_PATTERNS.findIndex((pattern) => pattern.test(name)) as Weekday
}

function daySpan(from: Weekday, to: Weekday): Weekday[] {
  const length = ((to - from + 7) % 7) + 1
  return Array.from({ length }, (_, step) => ((from + step) % 7) as Weekday)
}

/** The first time or time range in the text; a bare number such as "2 chapters" is skipped. */
function takeTime(text: string) {
  for (const range of text.matchAll(TIME_RANGE)) {
    const [, h1, m1, mer1, h2, m2, mer2] = range
    const end = toMinutes(h2, m2, mer2)
    const start = end === null ? null : rangeStart(h1, m1, mer1, mer2, end)
    if (start !== null && end !== null && start < end && (mer1 || mer2 || m1 || m2)) {
      return { rest: cut(text, range), range: timeRange(start, end) }
    }
  }
  for (const single of text.matchAll(SINGLE_TIME)) {
    const [, hour, minute, meridiem] = single
    const start = meridiem || minute ? toMinutes(hour, minute, meridiem) : null
    if (start !== null) {
      return { rest: cut(text, single), range: timeRange(start, Math.min(start + 60, LAST_MINUTE)) }
    }
  }
  return null
}

function cut(text: string, match: RegExpExecArray): string {
  return `${text.slice(0, match.index)}${GAP}${text.slice(match.index + match[0].length)}`
}

/** "6-7pm" means 18:00; "11-1pm" means 11:00, so try the end's half of the day first. */
function rangeStart(
  hour: string | undefined,
  minute: string | undefined,
  meridiem: string | undefined,
  endMeridiem: string | undefined,
  end: number,
): number | null {
  if (meridiem || !endMeridiem) return toMinutes(hour, minute, meridiem)
  const sameHalf = toMinutes(hour, minute, endMeridiem)
  if (sameHalf !== null && sameHalf < end) return sameHalf
  return toMinutes(hour, minute, endMeridiem.toLowerCase() === 'pm' ? 'am' : 'pm')
}

function toMinutes(
  hourText: string | undefined,
  minuteText: string | undefined,
  meridiem: string | undefined,
): number | null {
  const hour = Number(hourText)
  const minute = minuteText ? Number(minuteText) : 0
  if (minute > 59) return null
  if (!meridiem) return hour <= 23 ? hour * 60 + minute : null
  if (hour < 1 || hour > 12) return null
  const pm = meridiem.toLowerCase() === 'pm'
  return ((hour % 12) + (pm ? 12 : 0)) * 60 + minute
}

function timeRange(start: number, end: number) {
  return { start_time: clock(start), end_time: clock(end) }
}

function clock(minutes: number): TimeOfDay {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}

function nextOccurrence(today: LocalDate, days: Weekday[]): LocalDate {
  if (days.length === 0) return today
  const start = weekdayOf(today)
  const ahead = Math.min(...days.map((day) => (day - start + 7) % 7))
  return addDaysLocalDate(today, ahead)
}

function todoRepeat(days: Weekday[], everyDay: boolean): RepeatRule | null {
  if (everyDay) return { type: 'daily' }
  return days.length > 1 ? { type: 'weekly', days } : null
}

function cleanTitle(text: string): string {
  return text
    .replace(LEAD_IN, '')
    .replace(JOIN, '')
    .replace(/\uE000/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;&-]+|[\s,;&-]+$/g, '')
    .trim()
}
