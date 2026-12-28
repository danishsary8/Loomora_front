import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ClickSpark } from '@/components/reactbits/ClickSpark'
import { Checkbox, Chip, iconActionClass } from '@/components/ui'
import { BellIcon, PencilIcon, PlusIcon, RepeatIcon, TrashIcon } from '@/components/ui/icons'
import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { isPendingTodo } from '@/features/todos/optimisticTodo'
import type { Priority, TodayTodo } from '@/features/todos/types'
import { cn } from '@/lib/cn'
import { focusNeighbourRow } from '@/lib/focusNeighbourRow'
import { listStaggerItem } from '@/styles/motion'
import { colors } from '@/styles/tokens'
import { DoneStamp } from './DoneStamp'

// Literal classes so Tailwind keeps them. The rail repeats the priority label, so color is never the only cue.
const PRIORITY_RAIL: Record<Priority, string> = {
  high: 'bg-priority-high',
  normal: 'bg-priority-normal',
  low: 'bg-priority-low',
}

interface TodoRowProps {
  todo: TodayTodo
  onToggle: (id: string, done: boolean) => void
  onEdit: (todo: TodayTodo) => void
  onDelete: (todo: TodayTodo) => void
  onAddSubtask: (parent: TodayTodo) => void
  formatDate: (date: string) => string
}

export function TodoRow({ todo, ...actions }: TodoRowProps) {
  const { t, i18n } = useTranslation()
  const reduceMotion = useReducedMotion()
  const done = todo.done_at !== null
  const pending = isPendingTodo(todo.id)
  const [sparks, setSparks] = useState(0)
  const child = todo.parent_id !== null
  const canAddSubtask = !done || (todo.due_date !== null && !todo.overdue)
  const repeat = todo.repeat_rule
  const repeatLabel =
    repeat?.type === 'daily'
      ? t('today.repeatsDaily')
      : repeat?.type === 'weekly'
        ? t('today.repeatsWeekly', {
            days: new Intl.ListFormat(i18n.resolvedLanguage, { style: 'narrow' }).format(
              repeat.days.map((day) => t(`weekdays.short.${day}`)),
            ),
          })
        : null
  const total = todo.subtasks.length
  const completed = todo.subtasks.filter(({ done_at }) => done_at !== null).length
  const { instant } = useClockDisplay()
  // A pending reminder, so the row confirms one was set. Done or dismissed ones no longer fire.
  const reminder = !done && todo.remind_at && !todo.remind_dismissed_at ? todo.remind_at : null
  const hasMeta = !child || todo.priority !== 'normal' || todo.overdue || todo.old

  return (
    <m.li
      variants={child ? undefined : listStaggerItem(Boolean(reduceMotion))}
      data-testid={child ? 'subtask-row' : 'todo-row'}
      data-done={done}
      className={cn(
        'relative min-w-0 transition-colors duration-fast ease-elemental',
        child
          ? 'rounded-md border-hairline border-border-subtle bg-paper px-3 py-2'
          : 'py-3 pl-4 pr-3',
        done && 'bg-paper/70',
      )}
    >
      {!child && (
        <span
          aria-hidden="true"
          data-testid="priority-rail"
          data-priority={todo.priority}
          className={cn(
            'absolute inset-y-0 left-0 w-1',
            PRIORITY_RAIL[todo.priority],
            done && 'opacity-40',
          )}
        />
      )}
      {/* A size container: the row's own width, not the screen's, places the category chip. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 [container-type:inline-size]">
        <Checkbox
          shape="circle"
          checked={done}
          disabled={pending}
          onChange={(e) => {
            if (e.target.checked) setSparks((count) => count + 1)
            actions.onToggle(todo.id, e.target.checked)
          }}
          overlay={<ClickSpark burst={sparks} color={colors.accent} className="left-3 top-1/2" />}
          aria-label={t('today.markDone', { title: todo.title })}
          className="min-w-[min(100%,17rem)] flex-1 [@container(max-width:20rem)]:basis-full py-0.5 [&>span:last-child]:min-w-0"
          label={
            <span className="flex min-w-0 flex-col gap-1">
              <span
                className={cn(
                  'break-words text-[0.9375rem] font-semibold leading-snug text-ink',
                  done && 'text-muted line-through',
                )}
              >
                {todo.title}
              </span>
              {repeatLabel && (
                <span className="flex items-center gap-1 text-xs font-medium text-muted">
                  <RepeatIcon className="size-3.5 shrink-0" />
                  {repeatLabel}
                </span>
              )}
              {reminder && (
                <span className="flex items-center gap-1 text-xs font-medium tabular-nums text-muted">
                  <BellIcon className="size-3.5 shrink-0" />
                  {t('today.remindsAt', { time: instant(reminder) })}
                </span>
              )}
              {hasMeta && (
                <span className="flex flex-wrap items-center gap-1.5 text-xs">
                  {!child && (
                    <Chip
                      category={todo.category}
                      className="min-h-6 px-2.5 text-xs [@container(min-width:30rem)]:hidden"
                    />
                  )}
                  {todo.priority !== 'normal' && (
                    <span
                      className={cn(
                        'inline-flex items-center rounded-full border-hairline px-2.5 py-0.5 font-medium',
                        todo.priority === 'high'
                          ? 'border-warning/35 bg-warning-surface text-warning'
                          : 'border-border-subtle bg-subtle text-muted',
                      )}
                    >
                      {t(`todoForm.priorities.${todo.priority}`)}
                    </span>
                  )}
                  {todo.overdue && (
                    <span className="inline-flex items-center rounded-full bg-danger px-2.5 py-0.5 font-semibold text-white">
                      {t('today.overdue')}
                    </span>
                  )}
                  {todo.old && (
                    <span className="inline-flex items-center rounded-full border-hairline border-border-subtle bg-subtle px-2.5 py-0.5 font-medium text-muted">
                      {t('today.old')}
                    </span>
                  )}
                  {todo.overdue && todo.due_date && (
                    <span className="font-medium tabular-nums text-muted">
                      {t('today.dueOn', { date: actions.formatDate(todo.due_date) })}
                    </span>
                  )}
                  {!child && (
                    <AnimatePresence initial={false}>
                      {done && <DoneStamp key="stamp" className="relative" />}
                    </AnimatePresence>
                  )}
                </span>
              )}
            </span>
          }
        />
        {pending ? (
          <span role="status" className="ml-auto shrink-0 text-xs font-semibold text-muted">
            {t('today.saving')}
          </span>
        ) : (
          <div className="ml-auto flex max-w-full flex-wrap items-center gap-1">
            {!child && (
              <Chip
                category={todo.category}
                className="hidden min-h-6 px-2.5 text-xs [@container(min-width:30rem)]:inline-flex"
              />
            )}
            <div className="flex max-w-full flex-wrap items-center rounded-full bg-subtle/60 text-muted [@container(min-width:30rem)]:bg-transparent">
              {!child && canAddSubtask && (
                <button
                  type="button"
                  onClick={() => actions.onAddSubtask(todo)}
                  aria-label={t('today.addSubtaskTo', { title: todo.title })}
                  className={iconActionClass}
                >
                  <PlusIcon className="h-icon-sm w-icon-sm" />
                </button>
              )}
              <button
                type="button"
                onClick={() => actions.onEdit(todo)}
                aria-label={t('today.editTodo', { title: todo.title })}
                className={iconActionClass}
              >
                <PencilIcon className="h-icon-sm w-icon-sm" />
              </button>
              <button
                type="button"
                onClick={(event) => {
                  focusNeighbourRow(event.currentTarget)
                  actions.onDelete(todo)
                }}
                aria-label={t('today.deleteTodo', { title: todo.title })}
                className={iconActionClass}
              >
                <TrashIcon className="h-icon-sm w-icon-sm" />
              </button>
            </div>
          </div>
        )}
      </div>
      {todo.notes && (
        <p className="mt-1.5 pl-9 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted">
          {todo.notes}
        </p>
      )}
      {!child && (
        <>
          {total > 0 && (
            <p
              className="mt-2 border-t-hairline border-border-subtle/70 pt-1.5 pr-1 text-right text-xs font-semibold tabular-nums text-muted"
              role="status"
            >
              <span aria-hidden="true">
                {t('today.subtaskProgress', { done: completed, total })}
              </span>
              <span className="sr-only">
                {t('today.subtaskProgressLabel', { done: completed, total })}
              </span>
            </p>
          )}
          {total > 0 && (
            <ul
              className="mt-2 ml-2 flex min-w-0 flex-col gap-2 border-l-hairline border-border-subtle pl-3"
              aria-label={t('today.subtaskList', { title: todo.title })}
            >
              {todo.subtasks.map((subtask) => (
                <TodoRow key={subtask.id} todo={subtask} {...actions} />
              ))}
            </ul>
          )}
        </>
      )}
    </m.li>
  )
}
