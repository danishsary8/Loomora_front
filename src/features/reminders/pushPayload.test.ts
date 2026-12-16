import { describe, expect, it } from 'vitest'
import { isFocusEndPush, isReminderPush, notificationPath } from './pushPayload'

const focusEnd = {
  type: 'focus_end',
  phase: 'focus',
  title: 'Focus time is up',
  body: 'Take a break, then start the next round.',
  url: '/focus',
}

describe('push payloads', () => {
  it('accepts a Focus phase end from the API', () => {
    expect(isFocusEndPush(focusEnd)).toBe(true)
    expect(isFocusEndPush({ ...focusEnd, phase: 'long_break' })).toBe(true)
  })

  it.each([
    ['an unknown phase', { ...focusEnd, phase: 'nap' }],
    ['another page', { ...focusEnd, url: 'https://example.com' }],
    ['an empty title', { ...focusEnd, title: '' }],
    ['a missing body', { ...focusEnd, body: undefined }],
    ['a reminder', { type: 'reminder', todo_id: 't', title: 'Call', body: '', url: '/today' }],
    ['nothing', null],
  ])('rejects %s as a Focus end', (_name, payload) => {
    expect(isFocusEndPush(payload)).toBe(false)
  })

  it('keeps accepting to-do reminders, and only them', () => {
    expect(
      isReminderPush({ type: 'reminder', todo_id: 't', title: 'Call', body: '', url: '/today' }),
    ).toBe(true)
    expect(isReminderPush(focusEnd)).toBe(false)
  })

  it('opens Focus for a Focus notification and Today for anything else', () => {
    expect(notificationPath({ type: 'focus_end' })).toBe('/focus')
    expect(notificationPath({ type: 'reminder', todoId: 't' })).toBe('/today')
    expect(notificationPath(null)).toBe('/today')
  })
})
