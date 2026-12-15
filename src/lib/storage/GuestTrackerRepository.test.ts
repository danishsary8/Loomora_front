import 'fake-indexeddb/auto'
import { EMPTY_DAY_LOG } from '@/features/trackers/types'
import { GuestDatabase } from './db'
import { GuestTrackerRepository } from './GuestTrackerRepository'
import { ValidationError } from './errors'

const DAY = '2026-12-15'
const NEXT = '2026-12-16'

let repo: GuestTrackerRepository

beforeEach(() => {
  repo = new GuestTrackerRepository(new GuestDatabase(`test-${crypto.randomUUID()}`))
})

describe('day log', () => {
  it('starts empty and keeps each day apart', async () => {
    expect(await repo.getLog(DAY)).toEqual(EMPTY_DAY_LOG)

    await repo.saveLog(DAY, { water_glasses: 3, mood: 'okay', energy: 2 })
    expect(await repo.getLog(DAY)).toEqual({ water_glasses: 3, mood: 'okay', energy: 2 })
    expect(await repo.getLog(NEXT)).toEqual(EMPTY_DAY_LOG)
  })

  it('rejects values the account API would refuse', async () => {
    await expect(repo.saveLog(DAY, { ...EMPTY_DAY_LOG, water_glasses: 21 })).rejects.toThrow(
      ValidationError,
    )
    await expect(repo.saveLog(DAY, { ...EMPTY_DAY_LOG, energy: 6 })).rejects.toThrow(
      ValidationError,
    )
  })
})

describe('habits', () => {
  const read = { id: crypto.randomUUID(), title: 'Read' }
  const walk = { id: crypto.randomUUID(), title: 'Walk' }

  it('saves the list in order with trimmed titles, undone', async () => {
    expect(await repo.listHabits(DAY)).toEqual([])
    const saved = await repo.saveHabits([{ ...read, title: '  Read ' }, walk], DAY)
    expect(saved).toEqual([
      { ...read, done: false },
      { ...walk, done: false },
    ])
  })

  it('ticks per day, keeps ticks through a reorder, and drops a removed habit with its ticks', async () => {
    await repo.saveHabits([read, walk], DAY)
    await repo.setHabitDone(read.id, DAY, true)
    await repo.setHabitDone(walk.id, NEXT, true)

    expect(await repo.listHabits(DAY)).toEqual([
      { ...read, done: true },
      { ...walk, done: false },
    ])
    expect(await repo.saveHabits([read], DAY)).toEqual([{ ...read, done: true }])

    await repo.saveHabits([read, walk], NEXT)
    expect(await repo.listHabits(NEXT)).toEqual([
      { ...read, done: false },
      { ...walk, done: false },
    ])

    await repo.setHabitDone(read.id, DAY, false)
    expect(await repo.listHabits(DAY)).toEqual([
      { ...read, done: false },
      { ...walk, done: false },
    ])
  })

  it('rejects a blank title and more than the limit', async () => {
    await expect(repo.saveHabits([{ ...read, title: '  ' }], DAY)).rejects.toThrow(ValidationError)
    const many = Array.from({ length: 11 }, (_, i) => ({ id: crypto.randomUUID(), title: `H${i}` }))
    await expect(repo.saveHabits(many, DAY)).rejects.toThrow(ValidationError)
  })
})

describe('GuestTrackerRepository.getStats', () => {
  it('fills every day in the range and counts ticks of habits the guest still has', async () => {
    const walk = { id: crypto.randomUUID(), title: 'Walk' }
    const gone = { id: crypto.randomUUID(), title: 'Gone' }
    await repo.saveHabits([walk, gone], DAY)
    await repo.setHabitDone(walk.id, DAY, true)
    await repo.setHabitDone(gone.id, DAY, true)
    await repo.saveHabits([walk], DAY)
    await repo.saveLog(DAY, { water_glasses: 4, mood: 'okay', energy: 3 })
    await repo.saveLog('2026-12-20', { water_glasses: 9, mood: null, energy: null })

    expect(await repo.getStats('2026-12-14', NEXT)).toEqual({
      from: '2026-12-14',
      to: NEXT,
      habits_total: 1,
      days: [
        { date: '2026-12-14', water_glasses: 0, mood: null, energy: null, habits_done: 0 },
        { date: DAY, water_glasses: 4, mood: 'okay', energy: 3, habits_done: 1 },
        { date: NEXT, water_glasses: 0, mood: null, energy: null, habits_done: 0 },
      ],
    })
  })
})
