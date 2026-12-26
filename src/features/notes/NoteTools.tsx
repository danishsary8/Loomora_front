import { type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { useTodayTodos } from '../todos/useTodos'
import { focusLinkPath } from '../focus/focusLink'
import { MAX_NOTE_BODY } from './types'

const token = /(\*\*[^*\n]+\*\*|_[^_\n]+_|\[Task:[^\]\n]+\]\(todo:[\w-]+\))/g
export function NoteText({ body }: { body: string }) {
  return (
    <>
      {body.split(token).map((part, i) => {
        if (i % 2 === 0) return part
        if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
        if (part.startsWith('_')) return <em key={i}>{part.slice(1, -1)}</em>
        const [label, id] = part.slice(6, -1).split('](todo:')
        return id ? (
          <Link
            className="font-semibold text-primary underline"
            to={focusLinkPath('todo', id)}
            key={i}
          >
            {label}
          </Link>
        ) : (
          part
        )
      })}
    </>
  )
}
export function NoteTools({
  field,
  body,
  change,
}: {
  field: RefObject<HTMLTextAreaElement>
  body: string
  change: (s: string) => void
}) {
  const { t } = useTranslation()
  const zone = useSession((s) => s.user?.timezone)
  const tasks = useTodayTodos(toLocalDate(new Date(), zone))
  function insert(marker: string, link?: string) {
    const input = field.current
    if (!input) return
    const start = input.selectionStart,
      end = input.selectionEnd
    const content = link ?? (body.slice(start, end) || t('writing.text'))
    const next = body.slice(0, start) + marker + content + marker + body.slice(end)
    change(next)
    requestAnimationFrame(() => {
      input.focus()
      input.setSelectionRange(start + marker.length, start + marker.length + content.length)
    })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {['**', '_'].map((mark) => (
        <button
          key={mark}
          type="button"
          onClick={() => insert(mark)}
          className="min-h-touch rounded-sm bg-primary-soft px-3 text-sm font-semibold text-primary"
        >
          {t(mark === '**' ? 'writing.bold' : 'writing.italic')}
        </button>
      ))}
      {tasks.data?.length ? (
        <select
          className="min-h-touch min-w-0 max-w-full rounded-sm border border-border-control bg-paper px-2 text-sm"
          value=""
          aria-label={t('writing.link')}
          onChange={(e) => {
            const todo = tasks.data.find((x) => x.id === e.target.value)
            if (todo)
              insert('', '[Task:' + todo.title.replace(/[\]\n]/g, ' ') + '](todo:' + todo.id + ')')
          }}
        >
          <option value="">{t('writing.link')}</option>
          {tasks.data.map((todo) => (
            <option key={todo.id} value={todo.id}>
              {todo.title}
            </option>
          ))}
        </select>
      ) : null}
      {body.length <= MAX_NOTE_BODY && body.match(token) && (
        <p className="w-full whitespace-pre-wrap rounded-sm bg-subtle p-3 text-sm [overflow-wrap:anywhere]">
          <NoteText body={body} />
        </p>
      )}
    </div>
  )
}
