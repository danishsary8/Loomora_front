import type { LocalDate } from '@/features/todos/types'
import type { DayLog, Habit, HabitInput, TrackerStats } from '@/features/trackers/types'
import type { ApiClient } from './client'

/** The day log, habits (B-062) and tracker stats (B-064) endpoints of docs/openapi.yaml. */
export function createTrackersApi({ request }: ApiClient) {
  return {
    getLog: (date: LocalDate, signal?: AbortSignal) =>
      request<{ data: DayLog & { date: LocalDate } }>('GET', `/days/${date}/log`, { signal }).then(
        ({ data: { water_glasses, mood, energy } }) => ({ water_glasses, mood, energy }),
      ),
    saveLog: (date: LocalDate, log: DayLog) =>
      request<{ data: DayLog & { date: LocalDate } }>('PUT', `/days/${date}/log`, {
        body: log,
      }).then(({ data: { water_glasses, mood, energy } }) => ({ water_glasses, mood, energy })),
    listHabits: (date: LocalDate, signal?: AbortSignal) =>
      request<{ data: Habit[] }>('GET', '/habits', { query: { date }, signal }).then((r) => r.data),
    saveHabits: (items: HabitInput[]) =>
      request<{ data: Habit[] }>('PUT', '/habits', { body: { items } }).then((r) => r.data),
    setHabitDone: (id: string, date: LocalDate, done: boolean) =>
      request<undefined>(done ? 'PUT' : 'DELETE', `/habits/${id}/checks/${date}`, {
        expectedStatus: 204,
      }),
    getStats: (from: LocalDate, to: LocalDate, signal?: AbortSignal) =>
      request<{ data: TrackerStats }>('GET', '/stats/trackers', {
        query: { from, to },
        signal,
      }).then((r) => r.data),
  }
}

export type TrackersApi = ReturnType<typeof createTrackersApi>
