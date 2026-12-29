import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Checkbox, iconActionClass } from '@/components/ui'
import { CheckIcon, PencilIcon, SparkleIcon, TrashIcon } from '@/components/ui/icons'
import { fieldClasses } from '@/components/ui/fieldClasses'
import type { LocalDate } from '@/features/todos/types'
import { newId } from '@/lib/id'
import { TrackerError } from './TrackerError'
import { HABIT_TITLE_MAX_LENGTH, MAX_HABITS, type Habit } from './types'
import { useHabits, useSaveHabits, useSetHabitDone } from './useTrackers'

/** Daily habits: tick them off for the day, or edit the list. */
export function HabitsCard({ date }: { date: LocalDate }) {
  const { t } = useTranslation()
  const headingId = useId()
  const habits = useHabits(date)
  const list = habits.data ?? []
  const [editing, setEditing] = useState(false)
  const showEditor = editing || (habits.isSuccess && list.length === 0)
  const done = list.filter((habit) => habit.done).length

  return (
    <section
      aria-labelledby={headingId}
      className="today-habits flex min-w-0 flex-col gap-3 rounded-lg p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className="flex min-w-0 items-center gap-2 text-lg font-bold leading-tight [overflow-wrap:anywhere]"
        >
          <SparkleIcon aria-hidden className="size-5 shrink-0" />
          {t('habits.title')}
        </h2>
        <div className="flex items-center gap-1">
          {list.length > 0 && (
            <p className="text-sm font-semibold tabular-nums text-muted">
              {t('habits.progress', { done, total: list.length })}
            </p>
          )}
          {list.length > 0 && (
            <button
              type="button"
              className={iconActionClass}
              aria-label={t(editing ? 'habits.doneEditing' : 'habits.edit')}
              aria-pressed={editing}
              onClick={() => setEditing(!editing)}
            >
              {editing ? <CheckIcon className="size-5" /> : <PencilIcon className="size-5" />}
            </button>
          )}
        </div>
      </div>
      {habits.isLoadingError ? (
        <TrackerError message={t('habits.loadError')} onRetry={() => void habits.refetch()} />
      ) : showEditor ? (
        <HabitEditor date={date} habits={list} onAdd={() => setEditing(true)} />
      ) : (
        <HabitChecklist date={date} habits={list} />
      )}
    </section>
  )
}

function HabitChecklist({ date, habits }: { date: LocalDate; habits: Habit[] }) {
  const { t } = useTranslation()
  const setDone = useSetHabitDone(date)
  return (
    <>
      <ul className="flex flex-col">
        {habits.map((habit) => (
          <li key={habit.id}>
            <Checkbox
              label={habit.title}
              checked={habit.done}
              onChange={(event) => setDone.mutate({ id: habit.id, done: event.target.checked })}
              className="w-full"
            />
          </li>
        ))}
      </ul>
      {setDone.isError && <TrackerError message={t('today.saveError')} />}
    </>
  )
}

interface HabitEditorProps {
  date: LocalDate
  habits: Habit[]
  /** Keeps the editor open after the first habit is added. */
  onAdd: () => void
}

function HabitEditor({ date, habits, onAdd }: HabitEditorProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const save = useSaveHabits(date)
  const [title, setTitle] = useState('')

  function add(event: FormEvent) {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    const id = newId()
    save.mutate((items) => [...items, { id, title: trimmed }], {
      // Give the words back, unless another habit is already being typed.
      onError: () => setTitle((current) => current || trimmed),
    })
    setTitle('')
    onAdd()
  }

  return (
    <div className="flex flex-col gap-3">
      {habits.length === 0 && <p className="text-sm text-muted">{t('habits.empty')}</p>}
      {habits.length > 0 && (
        <ul className="flex flex-col">
          {habits.map((habit) => (
            <li key={habit.id} className="flex min-h-touch items-center justify-between gap-2">
              <span className="min-w-0 break-words">{habit.title}</span>
              <button
                type="button"
                className={iconActionClass}
                aria-label={t('habits.remove', { title: habit.title })}
                onClick={() => save.mutate((items) => items.filter((item) => item.id !== habit.id))}
              >
                <TrashIcon className="size-5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {habits.length < MAX_HABITS ? (
        <form onSubmit={add} className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-sm font-semibold">
            {t('habits.new')}
          </label>
          <input
            id={inputId}
            value={title}
            maxLength={HABIT_TITLE_MAX_LENGTH}
            enterKeyHint="done"
            placeholder={t('habits.placeholder')}
            onChange={(event) => setTitle(event.target.value)}
            className={fieldClasses()}
          />
        </form>
      ) : (
        <p className="text-sm text-muted">{t('habits.limit', { count: MAX_HABITS })}</p>
      )}
      {save.isError && <TrackerError message={t('today.saveError')} />}
    </div>
  )
}
