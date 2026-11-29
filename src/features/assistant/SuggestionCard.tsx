import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Chip } from '@/components/ui'
import { CheckIcon } from '@/components/ui/icons'
import { useCreateScheduleItem } from '@/features/schedule/useSchedule'
import { useCreateTodo } from '@/features/todos/useTodos'
import { useClockDisplay } from '@/lib/time/useTimePreferences'
import type { AssistantAction } from './types'

type SaveableAction = Exclude<AssistantAction, { type: 'open_feedback' }>
type CardState = 'idle' | 'saving' | 'added' | 'dismissed' | 'failed'

interface SuggestionCardProps {
  action: AssistantAction
  onOpenFeedback: () => void
}

/** One suggestion. Add saves it through the usual to-do and schedule endpoints. */
export function SuggestionCard({ action, onOpenFeedback }: SuggestionCardProps) {
  const { t } = useTranslation()

  if (action.type === 'open_feedback') {
    return (
      <div className="flex flex-col gap-3 rounded-md border-hairline border-border-subtle bg-paper p-3">
        <p className="text-sm text-muted">{t('assistant.feedbackHint')}</p>
        <Button variant="secondary" onClick={onOpenFeedback}>
          {t('profile.feedback')}
        </Button>
      </div>
    )
  }

  return <SaveableSuggestion action={action} />
}

function SaveableSuggestion({ action }: { action: SaveableAction }) {
  const { t } = useTranslation()
  const [state, setState] = useState<CardState>('idle')
  const save = useSaveAction(action)

  if (state === 'dismissed') return null

  async function add() {
    setState('saving')
    try {
      await save()
      setState('added')
    } catch {
      setState('failed')
    }
  }

  return (
    <article className="flex flex-col gap-3 rounded-md border-hairline border-border-subtle bg-paper p-3 shadow-soft-sm">
      <SuggestionSummary action={action} />
      {state === 'added' ? (
        <p role="status" className="flex items-center gap-1.5 text-sm font-semibold text-success">
          <CheckIcon className="h-icon-sm w-icon-sm" />
          {t('assistant.added')}
        </p>
      ) : (
        <>
          {state === 'failed' && (
            <p role="alert" className="text-sm text-danger">
              {t('assistant.addFailed')}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void add()} disabled={state === 'saving'}>
              {t(state === 'saving' ? 'assistant.adding' : 'assistant.add')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setState('dismissed')}
              disabled={state === 'saving'}
            >
              {t('assistant.dismiss')}
            </Button>
          </div>
        </>
      )}
    </article>
  )
}

/**
 * Saves a suggestion. Subtasks are saved one by one; after a failure, trying again
 * continues with the first one not yet saved, so nothing is added twice.
 */
function useSaveAction(action: SaveableAction): () => Promise<unknown> {
  const createTodo = useCreateTodo()
  const createScheduleItem = useCreateScheduleItem()
  const savedSubtasks = useRef(0)

  switch (action.type) {
    case 'create_todo':
      return () => createTodo.mutateAsync(action.todo)
    case 'create_schedule_item':
      return () => createScheduleItem.mutateAsync(action.item)
    case 'add_subtasks':
      return async () => {
        for (const title of action.titles.slice(savedSubtasks.current)) {
          await createTodo.mutateAsync({ title, parent_id: action.parent_id })
          savedSubtasks.current += 1
        }
      }
  }
}

function SuggestionSummary({ action }: { action: SaveableAction }) {
  const { t, i18n } = useTranslation()
  const clock = useClockDisplay()

  if (action.type === 'add_subtasks') {
    return (
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold text-muted">
          {t('assistant.subtasks', { count: action.titles.length })}
        </p>
        <ul className="list-disc pl-5 text-ink [overflow-wrap:anywhere]">
          {action.titles.map((title, index) => (
            <li key={index}>{title}</li>
          ))}
        </ul>
      </div>
    )
  }

  const isTodo = action.type === 'create_todo'
  const { title, category } = isTodo ? action.todo : action.item
  const details = isTodo
    ? [
        action.todo.due_date &&
          t('today.dueOn', {
            date: new Intl.DateTimeFormat(i18n.language, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
            }).format(new Date(`${action.todo.due_date}T00:00:00`)),
          }),
        action.todo.repeat_rule &&
          (action.todo.repeat_rule.type === 'daily'
            ? t('today.repeatsDaily')
            : t('today.repeatsWeekly', {
                days: action.todo.repeat_rule.days.map((d) => t(`weekdays.short.${d}`)).join(', '),
              })),
      ]
    : [
        t('week.timeRange', {
          start: clock.wall(action.item.start_time),
          end: clock.wall(action.item.end_time),
        }),
        action.item.days.map((d) => t(`weekdays.short.${d}`)).join(', '),
      ]

  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-sm font-semibold text-muted">
        {t(isTodo ? 'assistant.newTodo' : 'assistant.newScheduleItem')}
      </p>
      <p className="font-semibold text-ink [overflow-wrap:anywhere]">{title}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        {category && <Chip category={category} />}
        {details.filter(Boolean).map((detail) => (
          <span key={String(detail)}>{detail}</span>
        ))}
      </div>
    </div>
  )
}
