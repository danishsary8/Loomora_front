import type { LocalDate } from '@/features/todos/types'
import { MOODS, type Mood, type TrackerDay, type TrackerStats, WATER_GOAL } from './types'

export interface TrackerSummary {
  /** The range's days up to today; later days have nothing to show yet. */
  days: TrackerDay[]
  /** Days with water, mood or energy logged. */
  loggedDays: number
  waterAverage: number | null
  goalDays: number
  energyAverage: number | null
  topMood: Mood | null
  habitsDone: number
  habitsPossible: number
  isEmpty: boolean
}

/** Averages over the days that were logged, so a skipped day does not drag them down. */
export function summarizeTrackers(stats: TrackerStats, today: LocalDate): TrackerSummary {
  const days = stats.days.filter(({ date }) => date <= today)
  const logged = days.filter(isLogged)
  const energies = logged.flatMap(({ energy }) => (energy === null ? [] : [energy]))
  const habitsDone = sum(days.map(({ habits_done }) => habits_done))

  return {
    days,
    loggedDays: logged.length,
    waterAverage:
      logged.length > 0 ? sum(logged.map((d) => d.water_glasses)) / logged.length : null,
    goalDays: days.filter(({ water_glasses }) => water_glasses >= WATER_GOAL).length,
    energyAverage: energies.length > 0 ? sum(energies) / energies.length : null,
    topMood: mostCommonMood(logged),
    habitsDone,
    habitsPossible: stats.habits_total * days.length,
    isEmpty: logged.length === 0 && habitsDone === 0,
  }
}

function isLogged({ water_glasses, mood, energy }: TrackerDay) {
  return water_glasses > 0 || mood !== null || energy !== null
}

/** On a tie, the brighter mood wins. */
function mostCommonMood(days: TrackerDay[]): Mood | null {
  let best: Mood | null = null
  let bestCount = 0
  for (const mood of [...MOODS].reverse()) {
    const count = days.filter((day) => day.mood === mood).length
    if (count > bestCount) {
      best = mood
      bestCount = count
    }
  }
  return best
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}
