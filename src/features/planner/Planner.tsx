import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { ArrowUpRightIcon } from '@/components/ui/icons'
import { useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button, Sheet } from '@/components/ui'
import { useSession } from '@/lib/api'
import { focusLinkPath } from '../focus/focusLink'
import type { Todo } from '../todos/types'
import type { Occurrence } from '../schedule/types'
import {
  clock,
  minute,
  priorityOrder,
  readPlan,
  suggest,
  swap,
  valid,
  type Slot,
  type Interval,
} from './plan'
import { durations, readPreferences } from './preferences'
import { CalendarSync } from './CalendarSync'

interface Props {
  short: boolean
  tasks: Todo[]
  day: string
  now: string
  zone?: string
  schedule: Occurrence[]
  onClose: () => void
}
export default function Planner({ short, tasks, day, now, zone, schedule, onClose }: Props) {
  const { t } = useTranslation()
  const { wall } = useClockDisplay()
  const owner = useSession((s) => s.user?.id ?? 'guest')
  const key = 'loomora.plan.' + owner + '.' + day
  const pending = priorityOrder(tasks.filter((task) => !task.done_at && !task.deleted_at))
  const titles = new Map(pending.map((task) => [task.id, task.title]))
  const [prefs] = useState(() => readPreferences('loomora.preferences.' + owner))
  const [duration, setDuration] = useState(short ? 15 : prefs.duration)
  const [from, setFrom] = useState(now)
  const [calendar, setCalendar] = useState<Interval[]>([])
  const busy = [
    ...calendar,
    ...schedule.map((s) => ({ start: minute(s.start_time), end: minute(s.end_time) })),
  ]
  function build() {
    return suggest(
      pending.map((task) => task.id),
      busy,
      Math.max(minute(now), minute(from)),
      duration,
      prefs.pause,
      prefs.until * 60,
    )
  }
  const [draft, setDraft] = useState(() => {
    const saved = readPlan(key).filter((s) => titles.has(s.id) && s.end > minute(now))
    return saved.length ? saved : build()
  })
  const slots = draft.filter((s) => titles.has(s.id)).sort((a, b) => a.start - b.start)
  const [notice, setNotice] = useState('')
  const moving = useRef('')
  const good = valid(slots, busy)
  function update(next: Slot[]) {
    setDraft(next)
    setNotice('')
  }
  function move(a: string, b?: string) {
    if (b && slots.some((s) => s.id === a)) update(swap(slots, a, b))
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(slots))
      setNotice(t('plan.saved'))
    } catch {
      setNotice(t('plan.failed'))
    }
  }
  return (
    <Sheet open onClose={onClose} title={t('plan.title')}>
      <div className="flex flex-col gap-4 [overflow-wrap:anywhere]">
        <p className="text-sm text-muted">
          {t('plan.hint', {
            pause: prefs.pause,
            until: prefs.until === 24 ? t('personal.midnight') : wall(clock(prefs.until * 60)),
          })}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold">
            {t('plan.from')}
            <input
              className="min-h-touch w-full rounded-sm border border-border-control bg-paper px-2"
              type="time"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            {t('plan.length')}
            <select
              className="min-h-touch rounded-sm border border-border-control bg-paper px-2"
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            >
              {durations.map((n) => (
                <option key={n} value={n}>
                  {t('plan.minutes', { count: n })}
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" disabled={!from} onClick={() => update(build())}>
            {t('plan.rebuild')}
          </Button>
        </div>
        {slots.map((s, i) => (
          <article
            key={s.id}
            draggable
            onDragStart={(e) => {
              moving.current = s.id
              e.dataTransfer.setData('text/plain', s.id)
            }}
            onDragEnd={() => (moving.current = '')}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              move(moving.current, s.id)
              moving.current = ''
            }}
            className="cursor-grab rounded-md border border-border-subtle bg-primary-soft p-3"
          >
            <Link
              draggable={false}
              className="flex min-h-touch items-center justify-between gap-2 font-semibold text-primary"
              to={focusLinkPath('todo', s.id) + '&minutes=' + (s.end - s.start)}
            >
              {titles.get(s.id)}
              <ArrowUpRightIcon className="size-4 shrink-0" aria-hidden />
            </Link>
            <div className="flex flex-wrap items-center gap-1">
              <input
                type="time"
                aria-label={t('plan.time', { title: titles.get(s.id) })}
                className="min-h-touch min-w-0 max-w-full rounded-sm border border-border-control bg-paper px-1"
                value={clock(s.start)}
                onChange={(e) => {
                  if (!e.target.value) return
                  const start = minute(e.target.value)
                  update(
                    slots.map((item) =>
                      item.id === s.id ? { ...s, start, end: start + s.end - s.start } : item,
                    ),
                  )
                }}
              />
              <span className="mr-auto text-sm">– {s.end < 1440 ? wall(clock(s.end)) : '—'}</span>
              {[-1, 1].map((dir) => (
                <button
                  key={dir}
                  className="size-11 rounded-full bg-paper disabled:opacity-40"
                  disabled={!slots[i + dir]}
                  aria-label={t(dir < 0 ? 'plan.up' : 'plan.down', { title: titles.get(s.id) })}
                  onClick={() => move(s.id, slots[i + dir]?.id)}
                >
                  {dir < 0 ? '↑' : '↓'}
                </button>
              ))}
            </div>
          </article>
        ))}
        {!slots.length && <p>{t('plan.empty')}</p>}
        {pending.length > slots.length && (
          <p className="text-sm">{t('plan.left', { count: pending.length - slots.length })}</p>
        )}
        {!good && (
          <p role="alert" className="text-danger">
            {t('plan.conflict')}
          </p>
        )}
        <Button disabled={!good || !slots.length} onClick={save}>
          {t('plan.save')}
        </Button>
        <p role="status" className="text-sm">
          {notice}
        </p>
        <CalendarSync
          day={day}
          zone={zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}
          slots={good ? slots : []}
          titles={titles}
          onBusy={setCalendar}
        />
      </div>
    </Sheet>
  )
}
