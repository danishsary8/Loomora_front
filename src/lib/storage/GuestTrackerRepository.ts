import type { LocalDate } from '@/features/todos/types'
import type { DayLog, Habit, HabitInput, TrackerRepository } from '@/features/trackers/types'
import { EMPTY_DAY_LOG } from '@/features/trackers/types'
import { checkDayLog, checkHabits } from '@/features/trackers/validation'
import type { GuestDatabase } from './db'
import { openGuestDatabase } from './openGuestDatabase'

/** Guest trackers in IndexedDB: one log row per day, habits by id, a check row per done day. */
export class GuestTrackerRepository implements TrackerRepository {
  private readonly open: () => Promise<GuestDatabase>

  constructor(db?: GuestDatabase) {
    this.open = db ? () => Promise.resolve(db) : openGuestDatabase
  }

  async getLog(date: LocalDate): Promise<DayLog> {
    const db = await this.open()
    const row = await db.dayLogs.get(date)
    return row
      ? { water_glasses: row.water_glasses, mood: row.mood, energy: row.energy }
      : EMPTY_DAY_LOG
  }

  async saveLog(date: LocalDate, log: DayLog): Promise<DayLog> {
    const checked = checkDayLog(log)
    const db = await this.open()
    if (isEmpty(checked)) await db.dayLogs.delete(date)
    else await db.dayLogs.put({ date, ...checked })
    return checked
  }

  async listHabits(date: LocalDate): Promise<Habit[]> {
    const db = await this.open()
    const habits = await db.habits.orderBy('position').toArray()
    const done = await db.habitChecks.where('date').equals(date).toArray()
    const doneIds = new Set(done.map(({ habitId }) => habitId))
    return habits.map(({ id, title }) => ({ id, title, done: doneIds.has(id) }))
  }

  async saveHabits(items: HabitInput[], date: LocalDate): Promise<Habit[]> {
    const checked = checkHabits(items)
    const db = await this.open()
    await db.transaction('rw', db.habits, db.habitChecks, async () => {
      const keep = new Set(checked.map(({ id }) => id))
      const removed = (await db.habits.toArray())
        .filter(({ id }) => !keep.has(id))
        .map(({ id }) => id)
      await db.habits.bulkDelete(removed)
      await db.habitChecks.where('habitId').anyOf(removed).delete()
      await db.habits.bulkPut(checked.map((item, position) => ({ ...item, position })))
    })
    return this.listHabits(date)
  }

  async setHabitDone(id: string, date: LocalDate, done: boolean): Promise<void> {
    const db = await this.open()
    if (done) await db.habitChecks.put({ habitId: id, date })
    else await db.habitChecks.delete([id, date])
  }
}

function isEmpty({ water_glasses, mood, energy }: DayLog) {
  return water_glasses === 0 && mood === null && energy === null
}
