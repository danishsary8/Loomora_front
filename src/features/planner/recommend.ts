import type { Todo } from '../todos/types'
import type { Preferences } from './preferences'
import { priorityOrder, suggest, valid, type Interval, type Slot } from './plan'

export function recommend(
  tasks: Todo[],
  busy: Interval[],
  saved: Slot[],
  now: number,
  prefs: Preferences,
) {
  const pending = priorityOrder(tasks.filter((task) => !task.done_at && !task.deleted_at))
  const cutoff = prefs.until * 60
  const current = saved
    .filter((slot) => slot.end > now && pending.some((task) => task.id === slot.id))
    .sort((a, b) => a.start - b.start)[0]
  if (current) {
    if (!valid([current], busy) || current.end > cutoff) return
    return { ...current, reason: 'saved' as const }
  }
  const first = pending[0]
  if (!first) return
  const normal = suggest([first.id], busy, now, prefs.duration, prefs.pause, cutoff)[0]
  const shorter =
    prefs.duration > 15 ? suggest([first.id], busy, now, 15, prefs.pause, cutoff)[0] : undefined
  if (shorter && (!normal || shorter.start < normal.start))
    return { ...shorter, reason: 'short' as const }
  if (normal)
    return {
      ...normal,
      reason: first.priority === 'high' ? ('priority' as const) : ('next' as const),
    }
}
