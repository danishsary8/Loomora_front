import { calendarFile } from './ical'
import { recommend } from './recommend'
import { suggest } from './plan'
import { palette } from '@/styles/theme'
import type { Todo } from '../todos/types'
import { calendarBlocks } from './calendar'

const tasks = [
  { id: 'one', priority: 'normal' },
  { id: 'urgent', priority: 'high' },
] as Todo[]
const prefs = { duration: 25, pause: 10, until: 18 }
const slot = { start: 600, end: 625, id: 'one' }
it('switches local themes at 7 and 19 and follows system only when selected', () => {
  expect([6, 7, 18, 19].map((hour) => palette('cycle', hour, false))).toEqual([
    'dark',
    'light',
    'light',
    'dark',
  ])
  expect(palette('system', 12, true)).toBe('dark')
  expect(palette('spring', 22, true)).toBe('spring')
})
it('offers a short gap to the highest priority task and respects saved times', () => {
  expect(recommend(tasks, [{ start: 500, end: 590 }], [], 480, prefs)).toMatchObject({
    reason: 'short',
    start: 480,
    end: 495,
    id: 'urgent',
  })
  expect(recommend(tasks, [], [slot], 480, prefs)).toMatchObject({ ...slot, reason: 'saved' })
  expect(recommend(tasks, [slot], [slot], 480, prefs)).toBeUndefined()
  expect(recommend(tasks, [], [], 1070, prefs)).toBeUndefined()
  expect(suggest(['1', '2', '3'], [], 1020, 25, 10, 1080).map((s) => s.start)).toEqual([1020, 1055])
})
it('rounds calendar events ending just past a minute up', () => {
  expect(
    calendarBlocks(
      [
        {
          id: '1',
          start: { dateTime: '2026-10-01T10:00:00Z' },
          end: { dateTime: '2026-10-01T10:15:30Z' },
        },
      ],
      '2026-10-01',
      'UTC',
      new Set(),
    ),
  ).toEqual([{ start: 600, end: 616 }])
})
it('escapes calendar fields, folds Unicode safely and resolves local times', () => {
  const data = calendarFile(
    '2026-10-01',
    'Asia/Phnom_Penh',
    [slot],
    new Map([['one', 'Read, review\nEND:VEVENT' + '🌱'.repeat(50)]]),
  )
  expect(data).toContain('DTSTART:20261001T030000Z')
  expect(data).toContain('SUMMARY:Read\\, review\\nEND:VEVENT')
  expect(data.split('\r\n').every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true)
  expect(data.split('\r\nEND:VEVENT')).toHaveLength(2)
})
it('rejects both skipped and repeated hours', () => {
  for (const [day, start] of [
    ['2026-03-08', 135],
    ['2026-11-01', 75],
  ] as const) {
    expect(() =>
      calendarFile(day, 'America/New_York', [{ ...slot, start, end: start + 15 }], new Map()),
    ).toThrow()
  }
})
