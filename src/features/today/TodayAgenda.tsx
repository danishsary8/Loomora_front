import { useTranslation } from 'react-i18next'
import type { Occurrence } from '@/features/schedule'
import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { cn } from '@/lib/cn'

export function TodayAgenda({
  schedule,
  highlighted,
  onOpen,
}: {
  schedule: Occurrence[]
  highlighted: Occurrence | null
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const { wall } = useClockDisplay()
  if (!schedule.length) return null
  const upcomingIndex = highlighted ? schedule.indexOf(highlighted) : -1
  const start = Math.min(Math.max(0, upcomingIndex - 1), Math.max(0, schedule.length - 5))
  return (
    <section
      aria-labelledby="today-agenda"
      className="flex min-w-0 flex-col gap-2 rounded-lg border border-border-subtle bg-paper p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2 id="today-agenda" className="font-serif text-2xl font-bold tracking-tight">
          {t('today.agenda')}
        </h2>
        <button
          className="min-h-touch rounded-md px-2 text-sm font-semibold text-primary hover:bg-primary-soft"
          onClick={onOpen}
        >
          {t('today.viewSchedule')}
        </button>
      </div>
      <ol className="grid gap-2">
        {schedule.slice(start, start + 5).map((item) => (
          <li
            key={item.schedule_item_id}
            className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 text-sm"
          >
            <span className="whitespace-nowrap tabular-nums text-muted">
              {wall(item.start_time)}
            </span>
            <span
              className={cn(
                'min-w-0 rounded-md border-l-2 px-3 py-2 [overflow-wrap:anywhere]',
                item === highlighted
                  ? 'border-primary bg-primary-soft font-semibold'
                  : 'border-primary/30 bg-primary-soft/50',
              )}
            >
              {item.title}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
