import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import type { LocalDate } from '@/features/todos/types'
import { todoKeys, useSetTodoDone } from '@/features/todos/useTodos'
import { todosApi, useSession } from '@/lib/api'
import { takePushAction } from './pushState'

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function PushReminderAction({ today }: { today: LocalDate }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const client = useQueryClient()
  const { mutateAsync: complete } = useSetTodoDone(today, 'always')
  const handled = useRef<string>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const nonce = params.get('pushAction')
    if (!nonce || handled.current === nonce) return
    handled.current = nonce
    const id = params.get('reminder')
    const action = params.get('action')
    const next = new URLSearchParams(params)
    next.delete('pushAction')
    next.delete('reminder')
    next.delete('action')
    setParams(next, { replace: true })
    const { generation, token, user } = useSession.getState()
    if (!token || !user || !UUID.test(nonce) || !id || !UUID.test(id)) return
    if (action !== 'done' && action !== 'snooze') return

    const sameSession = () => useSession.getState().generation === generation
    void (async () => {
      if (!(await takePushAction(nonce, user.id, id, action)) || !sameSession()) return
      if (action === 'done') {
        await complete({ id, done: true, sessionToken: token })
      } else {
        await todosApi.snoozeReminder(id, 10)
        if (sameSession())
          await client.invalidateQueries({ queryKey: todoKeys.sessionLists(generation) })
      }
      if (sameSession()) {
        await client.invalidateQueries({ queryKey: todoKeys.reminders(user.id, generation) })
      }
    })().catch(() => {
      if (sameSession()) setFailed(true)
    })
  }, [params, setParams, client, complete])

  return failed ? (
    <p
      role="alert"
      className="rounded-md border-hairline border-danger/30 bg-paper p-3 text-sm text-danger"
    >
      {t('pushNotifications.actionError')}
    </p>
  ) : null
}
