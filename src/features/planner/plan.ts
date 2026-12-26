import { PRIORITIES, type Todo } from '@/features/todos/types'

export type Interval = { start: number; end: number }
export type Slot = Interval & { id: string }
export const minute = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
export const clock = (m: number) =>
  [Math.floor(m / 60), m % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end

export function priorityOrder(tasks: Todo[]) {
  return [...tasks].sort(
    (a, b) =>
      PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority) ||
      (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'),
  )
}

// Merge occupied time by advancing a single cursor. Respect the selected break and end of day.
export function suggest(
  ids: string[],
  busy: Interval[],
  from: number,
  duration: number,
  pause = 5,
  until = 1440,
) {
  const slots: Slot[] = []
  let cursor = Math.ceil(from / 5) * 5
  for (const block of [...busy, { start: Math.min(until, 1439), end: 1440 }].sort(
    (a, b) => a.start - b.start,
  )) {
    while (slots.length < ids.length && cursor + duration <= block.start) {
      const id = ids[slots.length]
      if (!id || !Number.isFinite(duration) || duration <= 0) return slots
      slots.push({ id, start: cursor, end: cursor + duration })
      cursor += duration + Math.max(0, pause)
    }
    cursor = Math.max(cursor, block.end)
  }
  return slots
}
export function valid(slots: Slot[], busy: Interval[]) {
  return (
    new Set(slots.map((s) => s.id)).size === slots.length &&
    slots.every(
      (s, i) =>
        typeof s.id === 'string' &&
        Number.isInteger(s.start) &&
        Number.isInteger(s.end) &&
        s.start >= 0 &&
        s.start < s.end &&
        s.end < 1440 &&
        !busy.some((b) => overlaps(s, b)) &&
        !slots.slice(0, i).some((b) => overlaps(s, b)),
    )
  )
}
export function swap(slots: Slot[], a: string, b: string) {
  return slots.map((s) => ({ ...s, id: s.id === a ? b : s.id === b ? a : s.id }))
}
export function readPlan(key: string): Slot[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(data) && valid(data, [])) return data
  } catch {
    /* Blocked storage or invalid data should never prevent planning. */
  }
  return []
}
