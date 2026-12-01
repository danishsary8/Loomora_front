import { useTranslation } from 'react-i18next'
import type { TimeOfDay, Weekday } from '@/features/schedule/types'
import type { LocalDate, RepeatRule } from '@/features/todos/types'
import { useClockDisplay } from '@/lib/time/useTimePreferences'

/** The parts of a new to-do or schedule item that are shown before it is saved. */
export type PlanDetailsInput =
  | { kind: 'todo'; due_date?: LocalDate | null; repeat?: RepeatRule | null }
  | { kind: 'schedule'; start_time: TimeOfDay; end_time: TimeOfDay; days: Weekday[] }

/** Short display lines ("Due Wed, Dec 2", "18:00–19:00", "Mon, Tue") for a proposed item. */
export function usePlanDetails() {
  const { t, i18n } = useTranslation()
  const clock = useClockDisplay()
  const dayList = (days: Weekday[]) => days.map((d) => t(`weekdays.short.${d}`)).join(', ')

  return (input: PlanDetailsInput): string[] => {
    if (input.kind === 'schedule') {
      return [
        t('week.timeRange', {
          start: clock.wall(input.start_time),
          end: clock.wall(input.end_time),
        }),
        dayList(input.days),
      ]
    }
    const due =
      input.due_date &&
      t('today.dueOn', {
        date: new Intl.DateTimeFormat(i18n.language, {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }).format(new Date(`${input.due_date}T00:00:00`)),
      })
    const repeat =
      input.repeat &&
      (input.repeat.type === 'daily'
        ? t('today.repeatsDaily')
        : t('today.repeatsWeekly', { days: dayList(input.repeat.days) }))
    return [due, repeat].filter((detail): detail is string => Boolean(detail))
  }
}
