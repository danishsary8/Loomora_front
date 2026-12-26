import type { ScheduleItem, Weekday } from '../types'
import {
  copyDayChanges,
  gridHours,
  itemsOnWeekday,
  placeInLanes,
  spanOf,
  titleLinesFor,
  todayWeekday,
  weekDatesFor,
  weekTotals,
} from './weekPlan'

function item(id: string, start: string, days: Weekday[], end = '23:00'): ScheduleItem {
  return {
    id,
    title: id,
    category: 'other',
    start_time: start,
    end_time: end,
    days,
    starts_on: '2026-10-01',
    ends_on: null,
    created_at: '2026-10-01T00:00:00.000Z',
    updated_at: '2026-10-01T00:00:00.000Z',
  }
}

describe('todayWeekday', () => {
  it('numbers Monday 0 to Sunday 6', () => {
    expect(todayWeekday(new Date(2026, 9, 26))).toBe(0)
    expect(todayWeekday(new Date(2026, 9, 29))).toBe(3)
    expect(todayWeekday(new Date(2026, 9, 25))).toBe(6)
  })
})

describe('itemsOnWeekday', () => {
  const items = [item('b', '10:00', [0, 2]), item('a', '08:00', [0]), item('c', '09:00', [1])]

  it('keeps only items that repeat on the day, earliest first', () => {
    expect(itemsOnWeekday(items, 0).map((i) => i.id)).toEqual(['a', 'b'])
    expect(itemsOnWeekday(items, 1).map((i) => i.id)).toEqual(['c'])
  })

  it('is empty for a free day', () => {
    expect(itemsOnWeekday(items, 5)).toEqual([])
  })

  it('breaks ties by end time, then id', () => {
    const tied = [item('z', '08:00', [0], '09:00'), item('y', '08:00', [0], '09:00')]
    expect(itemsOnWeekday(tied, 0).map((i) => i.id)).toEqual(['y', 'z'])
    const ends = [item('a', '08:00', [0], '10:00'), item('b', '08:00', [0], '09:00')]
    expect(itemsOnWeekday(ends, 0).map((i) => i.id)).toEqual(['b', 'a'])
  })
})

describe('copyDayChanges', () => {
  it('adds the target days to every item on the source day', () => {
    const items = [item('a', '08:00', [0]), item('b', '09:00', [0, 4])]
    expect(copyDayChanges(items, 0, [1, 2])).toEqual([
      { id: 'a', days: [0, 1, 2] },
      { id: 'b', days: [0, 1, 2, 4] },
    ])
  })

  it('leaves items on other days alone', () => {
    const items = [item('a', '08:00', [0]), item('other', '08:00', [3])]
    expect(copyDayChanges(items, 0, [1]).map((c) => c.id)).toEqual(['a'])
  })

  it('skips items that already repeat on every target day', () => {
    expect(copyDayChanges([item('a', '08:00', [0, 1])], 0, [1])).toEqual([])
  })

  it('ignores the source day among the targets', () => {
    expect(copyDayChanges([item('a', '08:00', [0])], 0, [0])).toEqual([])
  })

  it('does nothing for an empty source day', () => {
    expect(copyDayChanges([item('a', '08:00', [3])], 0, [1, 2])).toEqual([])
  })
})

describe('weekDatesFor', () => {
  it('computes calendar dates for Monday-first and Sunday-first weeks', () => {
    // 2026-11-27 is Friday (weekday 4)
    const friday = new Date('2026-11-27T12:00:00Z')
    const monFirst = weekDatesFor([0, 1, 2, 3, 4, 5, 6], friday, 'UTC')
    expect(monFirst[0].getUTCDate()).toBe(23)
    expect(monFirst[4].getUTCDate()).toBe(27)
    expect(monFirst[6].getUTCDate()).toBe(29)

    const sunFirst = weekDatesFor([6, 0, 1, 2, 3, 4, 5], friday, 'UTC')
    expect(sunFirst[6].getUTCDate()).toBe(22)
    expect(sunFirst[0].getUTCDate()).toBe(23)
    expect(sunFirst[5].getUTCDate()).toBe(28)
  })

  it('crosses month and year boundaries cleanly and handles empty weekdays', () => {
    // 2026-12-31 is Thursday (weekday 3)
    const newYearsEve = new Date('2026-12-31T12:00:00Z')
    const dates = weekDatesFor([0, 1, 2, 3, 4, 5, 6], newYearsEve, 'UTC')
    expect(dates[0].toISOString().slice(0, 10)).toBe('2026-12-28')
    expect(dates[3].toISOString().slice(0, 10)).toBe('2026-12-31')
    expect(dates[4].toISOString().slice(0, 10)).toBe('2027-01-01')
    expect(dates[6].toISOString().slice(0, 10)).toBe('2027-01-03')
    expect(weekDatesFor([], newYearsEve, 'UTC')).toEqual({})
  })
})

describe('week grid layout', () => {
  it('runs an end at or before the start to midnight', () => {
    expect(spanOf({ start_time: '22:00', end_time: '00:00' })).toEqual({ start: 1320, end: 1440 })
  })

  it('shows 08:00 to 18:00 by default and widens to fit every item', () => {
    expect(gridHours([])).toEqual({ first: 8, last: 18 })
    expect(gridHours([item('a', '06:30', [0], '07:00'), item('b', '19:00', [1], '20:15')])).toEqual(
      { first: 6, last: 21 },
    )
  })

  it('puts overlapping items side by side and keeps separate ones full width', () => {
    const placed = placeInLanes([
      item('a', '09:00', [0], '11:00'),
      item('b', '10:00', [0], '12:00'),
      item('c', '11:00', [0], '12:00'),
      item('d', '13:00', [0], '14:00'),
    ])
    expect(placed.map(({ gapBefore }) => gapBefore)).toEqual([0, 0, 0, 60])
    expect(placed.map(({ item: { id }, lane, lanes }) => [id, lane, lanes])).toEqual([
      ['a', 0, 2],
      ['b', 1, 2],
      ['c', 0, 2],
      ['d', 0, 1],
    ])
  })

  it('totals blocks and minutes for every repeat day', () => {
    expect(
      weekTotals([item('a', '09:00', [0, 2], '10:30'), item('b', '18:00', [4], '19:00')]),
    ).toEqual({ blocks: 3, minutes: 240 })
  })

  it('fits as many title lines as the block has room for under its time', () => {
    expect(titleLinesFor(30)).toBe(0)
    expect(titleLinesFor(50)).toBe(0)
    expect(titleLinesFor(60)).toBe(1)
    expect(titleLinesFor(90)).toBe(2)
    expect(titleLinesFor(120)).toBe(4)
  })
})
