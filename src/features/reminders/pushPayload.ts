/** Push messages the API sends (`reminders:push-due`), checked before the service worker trusts them. */
export interface ReminderPush {
  type: 'reminder'
  todo_id: string
  title: string
  body: string
  url: '/today'
}

export interface FocusEndPush {
  type: 'focus_end'
  phase: 'focus' | 'short_break' | 'long_break'
  title: string
  body: string
  url: '/focus'
}

const focusPhases: readonly unknown[] = ['focus', 'short_break', 'long_break']

function fields(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

export function isReminderPush(value: unknown): value is ReminderPush {
  const payload = fields(value)
  return (
    payload?.type === 'reminder' &&
    typeof payload.todo_id === 'string' &&
    typeof payload.title === 'string' &&
    typeof payload.body === 'string' &&
    payload.url === '/today'
  )
}

export function isFocusEndPush(value: unknown): value is FocusEndPush {
  const payload = fields(value)
  return (
    payload?.type === 'focus_end' &&
    focusPhases.includes(payload.phase) &&
    typeof payload.title === 'string' &&
    payload.title !== '' &&
    typeof payload.body === 'string' &&
    payload.url === '/focus'
  )
}

/** The page a tapped notification opens; anything unrecognised goes to Today. */
export function notificationPath(data: unknown): '/focus' | '/today' {
  return fields(data)?.type === 'focus_end' ? '/focus' : '/today'
}
