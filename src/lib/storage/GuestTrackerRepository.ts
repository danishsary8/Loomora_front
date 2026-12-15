import type { LocalDate } from '@/features/todos/types'
import type {
  DayLog,
  Habit,
  HabitInput,
  TrackerRepository,
  TrackerStats,
} from '@/features/trackers/types'
import { addDaysLocalDate } from '@/lib/date'
import { EMPTY_DAY_LOG } from '@/features/trackers/types'
import { checkDayLog, checkHabits } from '@/features/trackers/validation'
import type { GuestDatabase, StoredDayLog, StoredHabitCheck } from './db'
import { openGuestDatabase } from './openGuestDatabase'

/** Everything the guest tracked, as it was when the import read it. */
export interface GuestTrackerSnapshot {
  logs: StoredDayLog[]
  /** In display order. */
  habits: HabitInput[]
  checks: StoredHabitCheck[]
}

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

  /** Every day in `[from, to]`, like `GET /stats/trackers`; ticks count for current habits only. */
  async getStats(from: LocalDate, to: LocalDate): Promise<TrackerStats> {
    const db = await this.open()
    const [logs, habits, checks] = await Promise.all([
      db.dayLogs.where('date').between(from, to, true, true).toArray(),
      db.habits.toArray(),
      db.habitChecks.where('date').between(from, to, true, true).toArray(),
    ])
    const logByDate = new Map(logs.map((log) => [log.date, log]))
    const habitIds = new Set(habits.map(({ id }) => id))
    const doneByDate = new Map<LocalDate, number>()
    for (const { habitId, date } of checks) {
      if (habitIds.has(habitId)) doneByDate.set(date, (doneByDate.get(date) ?? 0) + 1)
    }
    const days = []
    for (let date = from; date <= to; date = addDaysLocalDate(date, 1)) {
      const log = logByDate.get(date) ?? EMPTY_DAY_LOG
      days.push({
        date,
        water_glasses: log.water_glasses,
        mood: log.mood,
        energy: log.energy,
        habits_done: doneByDate.get(date) ?? 0,
      })
    }
    return { from, to, habits_total: habits.length, days }
  }

  /** Everything tracked on this device, for the guest import (B-063). */
  async exportAll(): Promise<GuestTrackerSnapshot> {
    const db = await this.open()
    const [logs, habits, checks] = await Promise.all([
      db.dayLogs.orderBy('date').toArray(),
      db.habits.orderBy('position').toArray(),
      db.habitChecks.toArray(),
    ])
    return { logs, habits: habits.map(({ id, title }) => ({ id, title })), checks }
  }

  /** Removes the imported rows that have not changed since `snapshot`; later edits stay. */
  async clearImported(snapshot: GuestTrackerSnapshot): Promise<void> {
    const db = await this.open()
    await db.transaction('rw', db.dayLogs, db.habits, db.habitChecks, async () => {
      const logs = await db.dayLogs.bulkGet(snapshot.logs.map(({ date }) => date))
      const sameLogs = snapshot.logs.filter((log, index) => sameLog(logs[index], log))
      await db.dayLogs.bulkDelete(sameLogs.map(({ date }) => date))

      await db.habitChecks.bulkDelete(snapshot.checks.map(({ habitId, date }) => [habitId, date]))

      const habits = await db.habits.bulkGet(snapshot.habits.map(({ id }) => id))
      const sameHabits = snapshot.habits.filter(
        ({ title }, index) => habits[index]?.title === title,
      )
      const removed = sameHabits.map(({ id }) => id)
      await db.habits.bulkDelete(removed)
      await db.habitChecks.where('habitId').anyOf(removed).delete()
    })
  }
}

function sameLog(current: StoredDayLog | undefined, imported: StoredDayLog) {
  return (
    current?.water_glasses === imported.water_glasses &&
    current.mood === imported.mood &&
    current.energy === imported.energy
  )
}

function isEmpty({ water_glasses, mood, energy }: DayLog) {
  return water_glasses === 0 && mood === null && energy === null
}
