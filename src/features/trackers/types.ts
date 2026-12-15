import type { LocalDate } from '@/features/todos/types'

/** Lowest to highest, as in docs/openapi.yaml `DayLogFields`. */
export const MOODS = ['heavy', 'low', 'okay', 'good', 'bright'] as const
export type Mood = (typeof MOODS)[number]

export const MAX_WATER_GLASSES = 20
/** The goal the water card shows ("3 of 8 glasses"). */
export const WATER_GOAL = 8
export const ENERGY_LEVELS = [1, 2, 3, 4, 5] as const
export const MAX_HABITS = 10
export const HABIT_TITLE_MAX_LENGTH = 120

export interface DayLog {
  water_glasses: number
  mood: Mood | null
  energy: number | null
}

export const EMPTY_DAY_LOG: DayLog = { water_glasses: 0, mood: null, energy: null }

export interface HabitInput {
  id: string
  title: string
}

export interface Habit extends HabitInput {
  /** Done on the day the list was read for. */
  done: boolean
}

/** Guest (IndexedDB) or account (API) storage for the Today trackers. */
/** One day of trackers for Insights (`GET /stats/trackers`). */
export interface TrackerDay extends DayLog {
  date: LocalDate
  habits_done: number
}

export interface TrackerStats {
  from: LocalDate
  to: LocalDate
  /** How many habits the user has now; past lists are not kept. */
  habits_total: number
  days: TrackerDay[]
}

export interface TrackerRepository {
  getLog(date: LocalDate, signal?: AbortSignal): Promise<DayLog>
  saveLog(date: LocalDate, log: DayLog): Promise<DayLog>
  listHabits(date: LocalDate, signal?: AbortSignal): Promise<Habit[]>
  /** Replaces the whole list; the answer shows `done` for `date`. */
  saveHabits(items: HabitInput[], date: LocalDate): Promise<Habit[]>
  setHabitDone(id: string, date: LocalDate, done: boolean): Promise<void>
  getStats(from: LocalDate, to: LocalDate, signal?: AbortSignal): Promise<TrackerStats>
}
