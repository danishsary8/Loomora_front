export const durations = [15, 25, 50, 90]
export const pauses = [0, 5, 10, 15]
export const cutoffs = [18, 20, 22, 24]
export interface Preferences {
  duration: number
  pause: number
  until: number
}
const defaults = { duration: 25, pause: 5, until: 24 }
export function readPreferences(key: string): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (
      raw &&
      durations.includes(raw.duration) &&
      pauses.includes(raw.pause) &&
      cutoffs.includes(raw.until)
    )
      return raw
  } catch {
    /* Guest storage can be blocked. */
  }
  return defaults
}
