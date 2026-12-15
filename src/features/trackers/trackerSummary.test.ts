import { summarizeTrackers } from './trackerSummary'
import type { TrackerDay, TrackerStats } from './types'

const day = (date: string, change: Partial<TrackerDay> = {}): TrackerDay => ({
  date,
  water_glasses: 0,
  mood: null,
  energy: null,
  habits_done: 0,
  ...change,
})

const stats = (days: TrackerDay[], habits_total = 2): TrackerStats => ({
  from: days[0]?.date ?? '2026-12-10',
  to: days.at(-1)?.date ?? '2026-12-10',
  habits_total,
  days,
})

describe('summarizeTrackers', () => {
  it('averages over the days that were logged, not the empty ones', () => {
    const summary = summarizeTrackers(
      stats([
        day('2026-12-13', { water_glasses: 8, energy: 4, mood: 'good' }),
        day('2026-12-14'),
        day('2026-12-15', { water_glasses: 3, energy: 2, mood: 'good' }),
      ]),
      '2026-12-15',
    )
    expect(summary).toMatchObject({
      loggedDays: 2,
      waterAverage: 5.5,
      goalDays: 1,
      energyAverage: 3,
      topMood: 'good',
    })
  })

  it('leaves out days after today, so a week view does not count the future', () => {
    const summary = summarizeTrackers(
      stats([day('2026-12-15', { water_glasses: 2, habits_done: 1 }), day('2026-12-16')]),
      '2026-12-15',
    )
    expect(summary.days.map(({ date }) => date)).toEqual(['2026-12-15'])
    expect(summary).toMatchObject({ habitsDone: 1, habitsPossible: 2 })
  })

  it('picks the brighter mood when two moods are tied', () => {
    const summary = summarizeTrackers(
      stats([day('2026-12-14', { mood: 'low' }), day('2026-12-15', { mood: 'bright' })]),
      '2026-12-15',
    )
    expect(summary.topMood).toBe('bright')
  })

  it('reports nothing to show when nothing was tracked', () => {
    const summary = summarizeTrackers(
      stats([day('2026-12-14'), day('2026-12-15')], 0),
      '2026-12-15',
    )
    expect(summary).toMatchObject({
      isEmpty: true,
      waterAverage: null,
      energyAverage: null,
      topMood: null,
      habitsPossible: 0,
    })
  })

  it('still has something to show when only habits were ticked', () => {
    const summary = summarizeTrackers(stats([day('2026-12-15', { habits_done: 1 })]), '2026-12-15')
    expect(summary.isEmpty).toBe(false)
  })
})
