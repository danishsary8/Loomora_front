import type { LocalDate } from '@/features/todos/types'

/** A calendar date as "Dec 15" (or "Dec 15, 2026"), with no time zone shift. */
export function formatCalendarDate(date: LocalDate, locale: string, withYear = false): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(new Date(Date.UTC(y, m - 1, d)))
}
