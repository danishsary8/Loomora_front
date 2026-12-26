import { ArrowUpRightIcon } from '@/components/ui/icons'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Sheet, Input } from '@/components/ui'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { useTodayTodos } from '@/features/todos/useTodos'
import { focusLinkPath } from '@/features/focus/focusLink'
import { NAV_ITEMS } from './navItems'

export default function Commands({ close }: { close: () => void }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const zone = useSession((s) => s.user?.timezone)
  const tasks = useTodayTodos(toLocalDate(new Date(), zone))
  const actions = [
    { label: t('plan.title'), to: '/today?plan=1' },
    { label: t('commands.create'), to: '/notes?create=1' },
    ...NAV_ITEMS.map((item) => ({ label: t(item.labelKey), to: item.to })),
    { label: t('nav.notes'), to: '/notes' },
    { label: t('nav.profile'), to: '/profile' },
    ...(tasks.data ?? [])
      .filter((task) => !task.done_at)
      .map((task) => ({
        label: t('commands.focus', { title: task.title }),
        to: focusLinkPath('todo', task.id),
      })),
  ].filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()))
  function run(to: string) {
    close()
    void navigate(to)
  }
  return (
    <Sheet open onClose={close} initialFocusRef={field} title={t('commands.title')}>
      <Input
        ref={field}
        label={t('commands.find')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing && actions[0]) run(actions[0].to)
        }}
      />
      <div className="mt-3 flex flex-col gap-1">
        {actions.map((a) => (
          <button
            key={a.to}
            className="flex min-h-touch items-center justify-between rounded-sm px-3 text-left font-medium hover:bg-primary-soft focus:bg-primary-soft [overflow-wrap:anywhere]"
            onClick={() => run(a.to)}
          >
            {a.label}
            <ArrowUpRightIcon className="size-4 shrink-0" aria-hidden />
          </button>
        ))}
        {!actions.length && <p role="status">{t('commands.none')}</p>}
      </div>
    </Sheet>
  )
}
