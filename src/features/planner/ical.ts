import { zoneOffsetMs } from '@/lib/date'
import type { Slot } from './plan'

function escapeText(text: string) {
  return text
    .replaceAll('\\', '\\\\')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/[,;]/g, '\\$&')
}
// RFC 5545 folds lines at 75 octets without splitting multibyte characters.
function fold(line: string) {
  let result = '',
    width = 0
  const encoder = new TextEncoder()
  for (const character of line) {
    const bytes = encoder.encode(character).length
    if (width + bytes > 75) {
      result += '\r\n '
      width = 1
    }
    width += bytes
    result += character
  }
  return result
}
const stamp = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
export function calendarFile(
  day: string,
  zone: string,
  slots: Slot[],
  titles: Map<string, string>,
) {
  const midnight = Date.parse(day + 'T00:00:00Z')
  const offsets = new Set(
    [-1, 0, 1].map((delta) => zoneOffsetMs(midnight + delta * 86400000, zone)),
  )
  function instant(minute: number) {
    const wall = midnight + minute * 60000
    const candidates = [...offsets]
      .map((offset) => wall - offset)
      .filter((ms) => ms + zoneOffsetMs(ms, zone) === wall)
    if (candidates.length !== 1 || candidates[0] === undefined)
      throw new Error('Ambiguous or unavailable local time')
    return stamp(candidates[0])
  }
  const created = stamp(Date.now())
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Loomora//Planner//EN']
  for (const slot of slots) {
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + day + '-' + escapeText(slot.id) + '@loomora',
      'DTSTAMP:' + created,
      'DTSTART:' + instant(slot.start),
      'DTEND:' + instant(slot.end),
      'SUMMARY:' + escapeText(titles.get(slot.id) ?? ''),
      'END:VEVENT',
    )
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}
