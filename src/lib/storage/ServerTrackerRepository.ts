import type { LocalDate } from '@/features/todos/types'
import type { DayLog, HabitInput, TrackerRepository } from '@/features/trackers/types'
import type { TrackersApi } from '@/lib/api/trackers'

/** Account trackers through the API. `PUT /habits` answers for the user's today, so read back the day. */
export class ServerTrackerRepository implements TrackerRepository {
  constructor(private readonly api: TrackersApi) {}

  getLog(date: LocalDate, signal?: AbortSignal) {
    return this.api.getLog(date, signal)
  }

  saveLog(date: LocalDate, log: DayLog) {
    return this.api.saveLog(date, log)
  }

  listHabits(date: LocalDate, signal?: AbortSignal) {
    return this.api.listHabits(date, signal)
  }

  async saveHabits(items: HabitInput[], date: LocalDate) {
    await this.api.saveHabits(items)
    return this.api.listHabits(date)
  }

  setHabitDone(id: string, date: LocalDate, done: boolean) {
    return this.api.setHabitDone(id, date, done)
  }

  getStats(from: LocalDate, to: LocalDate, signal?: AbortSignal) {
    return this.api.getStats(from, to, signal)
  }
}
