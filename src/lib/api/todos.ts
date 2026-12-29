import type { SnoozeMinutes } from '@/features/todos/types'
import { DAY_LOAD_TIMEOUT_MS, type ApiClient } from './client'
import type { ApiTodo, TodoBody } from './types'

/** The to-do endpoints of docs/openapi.yaml. */
export function createTodosApi({ request }: ApiClient) {
  const one = (r: { data: ApiTodo }) => r.data
  return {
    listDueReminders: (signal?: AbortSignal) =>
      request<{ data: ApiTodo[] }>('GET', '/reminders/due', { signal }).then((r) => r.data),
    snoozeReminder: (id: string, minutes: SnoozeMinutes) =>
      request<{ data: ApiTodo }>('POST', `/todos/${id}/reminder/snooze`, {
        body: { minutes },
      }).then(one),
    dismissReminder: (id: string) =>
      request<{ data: ApiTodo }>('POST', `/todos/${id}/reminder/dismiss`).then(one),
    list: (date: string) =>
      request<{ data: ApiTodo[] }>('GET', '/todos', {
        query: { date },
        timeoutMs: DAY_LOAD_TIMEOUT_MS,
      }).then((r) => r.data),
    create: (body: TodoBody & { title: string; parent_id?: string | null }) =>
      request<{ data: ApiTodo }>('POST', '/todos', { body }).then(one),
    update: (id: string, body: TodoBody) =>
      request<{ data: ApiTodo }>('PATCH', `/todos/${id}`, { body }).then(one),
    setDone: (id: string) => request<{ data: ApiTodo }>('POST', `/todos/${id}/done`).then(one),
    clearDone: (id: string) => request<{ data: ApiTodo }>('DELETE', `/todos/${id}/done`).then(one),
    restore: (id: string) => request<{ data: ApiTodo }>('POST', `/todos/${id}/restore`).then(one),
    remove: (id: string) => request<undefined>('DELETE', `/todos/${id}`),
  }
}

export type TodosApi = ReturnType<typeof createTodosApi>
