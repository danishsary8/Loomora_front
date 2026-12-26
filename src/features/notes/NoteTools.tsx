import { type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { useTodayTodos } from '../todos/useTodos'
import { focusLinkPath } from '../focus/focusLink'
import { MAX_NOTE_BODY } from './types'

const token = /(\*\*[^*\n]+\*\*|_[^_\n]+_|\[Task:[^\]\n]+\]\(todo:[\w-]+\))/g
const check = /^- \[([ xX])\] (.+)$/
export function NoteText({ body, change }: { body: string; change?: (body: string) => void }) {
  const lines = body.split('\n')
  if (!lines.some((line) => check.test(line))) return <InlineText body={body} />
  return (
    <>
      {lines.map((line, i) => {
        const match = check.exec(line)
        if (!match)
          return (
            <span key={i} className="block">
              <InlineText body={line} />
            </span>
          )
        const done = match[1] !== ' '
        const title = match[2] ?? ''
        return (
          <span key={i} className="flex items-center gap-2">
            {change ? (
              <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  aria-label={title}
                  checked={done}
                  onChange={() => {
                    lines[i] = (done ? '- [ ] ' : '- [x] ') + title
                    change(lines.join('\n'))
                  }}
                />
              </label>
            ) : (
              <span aria-hidden>{done ? '✓' : '○'}</span>
            )}
            <span className={done ? 'line-through text-muted' : ''}>
              <InlineText body={title} />
            </span>
          </span>
        )
      })}
    </>
  )
}
function InlineText({ body }: { body: string }) {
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
      <button
        type="button"
        className="min-h-touch rounded-sm bg-primary-soft px-3 text-sm font-semibold text-primary"
        onClick={() => {
          const start = field.current?.selectionStart ?? body.length
          const index = body.lastIndexOf('\n', start - 1) + 1
          change(body.slice(0, index) + '- [ ] ' + body.slice(index))
          requestAnimationFrame(() => {
            field.current?.focus()
            field.current?.setSelectionRange(start + 6, start + 6)
          })
        }}
      >
        {t('writing.check')}
      </button>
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
      {body.length <= MAX_NOTE_BODY &&
        (body.match(token) || body.split('\n').some((line) => check.test(line))) && (
          <p className="w-full whitespace-pre-wrap rounded-sm bg-subtle p-3 text-sm [overflow-wrap:anywhere]">
            <NoteText body={body} change={change} />
          </p>
        )}
    </div>
  )
}
