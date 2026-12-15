import { ValidationError } from '@/lib/storage/errors'
import {
  HABIT_TITLE_MAX_LENGTH,
  MAX_HABITS,
  MAX_WATER_GLASSES,
  MOODS,
  type DayLog,
  type HabitInput,
} from './types'

/** The account API's day log rules, so guest data imports cleanly later. */
export function checkDayLog(log: DayLog): DayLog {
  const { water_glasses, mood, energy } = log
  if (!Number.isInteger(water_glasses) || water_glasses < 0 || water_glasses > MAX_WATER_GLASSES) {
    throw new ValidationError('water_glasses', `Water must be 0 to ${MAX_WATER_GLASSES} glasses.`)
  }
  if (mood !== null && !MOODS.includes(mood)) throw new ValidationError('mood', 'Unknown mood.')
  if (energy !== null && (!Number.isInteger(energy) || energy < 1 || energy > 5)) {
    throw new ValidationError('energy', 'Energy must be 1 to 5.')
  }
  return { water_glasses, mood, energy }
}

/** Trimmed titles, 1 to 120 characters, at most 10 habits. */
export function checkHabits(items: HabitInput[]): HabitInput[] {
  if (items.length > MAX_HABITS) {
    throw new ValidationError('items', `At most ${MAX_HABITS} habits.`)
  }
  return items.map(({ id, title }, index) => {
    const trimmed = title.trim()
    if (!trimmed || trimmed.length > HABIT_TITLE_MAX_LENGTH) {
      throw new ValidationError(`items.${index}.title`, 'Give each habit a short name.')
    }
    return { id, title: trimmed }
  })
}
