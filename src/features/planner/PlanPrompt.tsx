import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { useTranslation } from 'react-i18next'
import { ArrowRightIcon } from '@/components/ui/icons'
import { useSession } from '@/lib/api'
import type { Todo } from '../todos/types'
import type { Occurrence } from '../schedule/types'
import { readPreferences } from './preferences'
import { clock, minute, readPlan } from './plan'
import { recommend } from './recommend'

export function PlanPrompt({
  tasks,
  schedule,
  day,
  now,
  disabled,
  open,
}: {
  tasks: Todo[]
  schedule: Occurrence[]
  day: string
  now: string
  disabled: boolean
  open: (minutes?: number) => void
}) {
  const { t } = useTranslation()
  const { wall } = useClockDisplay()
  const owner = useSession((s) => s.user?.id ?? 'guest')
  const next = disabled
    ? undefined
    : recommend(
        tasks,
        schedule.map((s) => ({ start: minute(s.start_time), end: minute(s.end_time) })),
        readPlan('loomora.plan.' + owner + '.' + day),
        minute(now),
        readPreferences('loomora.preferences.' + owner),
      )
  const task = tasks.find((task) => task.id === next?.id)
  return (
    <section className="rounded-md bg-primary-soft px-4 py-1 text-primary">
      {next && task && (
        <p className="pt-2 text-sm [overflow-wrap:anywhere]">
          <span className="block text-xs font-semibold">
            {t(`personal.${next.reason}`)} · {wall(clock(next.start))} – {wall(clock(next.end))}
          </span>
          {t('personal.suggestion', {
            category: t(`categories.${task.category}`),
            minutes: next.end - next.start,
          })}
        </p>
      )}
      <button
        className="flex min-h-touch w-full items-center justify-between font-semibold"
        disabled={disabled}
        onClick={() => open(next?.reason === 'short' ? 15 : undefined)}
      >
        {t('plan.title')}
        <ArrowRightIcon className="size-4" aria-hidden />
      </button>
    </section>
  )
}
