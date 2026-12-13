import { describe, expect, it } from 'vitest'
import { parseQuickAdd } from './quickAdd'

// 2026-12-01 is a Tuesday.
const TODAY = '2026-12-01'
const parse = (text: string) => parseQuickAdd(text, TODAY)

describe('parseQuickAdd', () => {
  it('turns a time and days into a schedule item with a one-hour default', () => {
    expect(parse('Gym 6pm Mon-Fri')).toEqual({
      kind: 'schedule',
      title: 'Gym',
      start_time: '18:00',
      end_time: '19:00',
      days: [0, 1, 2, 3, 4],
    })
  })

  it('reads time ranges, 24-hour times and day lists', () => {
    expect(parse('Class 9:30-11am mon, wed, fri')).toEqual({
      kind: 'schedule',
      title: 'Class',
      start_time: '09:30',
      end_time: '11:00',
      days: [0, 2, 4],
    })
    expect(parse('Standup 14:00 to 14:15 weekdays')).toMatchObject({
      start_time: '14:00',
      end_time: '14:15',
      days: [0, 1, 2, 3, 4],
    })
  })

  it('understands daily, weekends and wrapping ranges', () => {
    expect(parse('Walk 7am daily')).toMatchObject({ days: [0, 1, 2, 3, 4, 5, 6] })
    expect(parse('Brunch 11am weekends')).toMatchObject({ days: [5, 6] })
    expect(parse('Shift 10pm Fri-Mon')).toMatchObject({ days: [0, 4, 5, 6], end_time: '23:00' })
  })

  it('finds the time after a plain number in the title', () => {
    expect(parse('Read 2 chapters 8pm weekdays')).toEqual({
      kind: 'schedule',
      title: 'Read 2 chapters',
      start_time: '20:00',
      end_time: '21:00',
      days: [0, 1, 2, 3, 4],
    })
    expect(parse('Room 4 study 3-4pm wed')).toMatchObject({
      kind: 'schedule',
      title: 'Room 4 study',
      start_time: '15:00',
      end_time: '16:00',
    })
  })

  it('drops joining words that belonged to the time or days', () => {
    expect(parse('Gym at 6pm mon')).toMatchObject({ kind: 'schedule', title: 'Gym' })
    expect(parse('Gym 7am every monday')).toMatchObject({ kind: 'schedule', title: 'Gym' })
    expect(parse('Yoga 7AM weekdays and sat')).toMatchObject({
      title: 'Yoga',
      days: [0, 1, 2, 3, 4, 5],
    })
    expect(parse('Gym at 6pm with Tom on mon')).toMatchObject({ title: 'Gym with Tom' })
    expect(parse('Do taxes by fri')).toMatchObject({ kind: 'todo', title: 'Do taxes' })
    expect(parse('Call mom on tomorrow')).toMatchObject({ kind: 'todo', title: 'Call mom' })
  })

  it('keeps joining words that are part of the title', () => {
    expect(parse('Look at the plan tomorrow')).toMatchObject({ title: 'Look at the plan' })
    expect(parse('Salt and pepper mon')).toMatchObject({ title: 'Salt and pepper' })
  })

  it('caps the default end time at the end of the day', () => {
    expect(parse('Late 11:30pm Sat')).toMatchObject({ start_time: '23:30', end_time: '23:59' })
  })

  it('makes a dated to-do from today, tomorrow or a single weekday', () => {
    expect(parse('Call mom tomorrow')).toEqual({
      kind: 'todo',
      title: 'Call mom',
      due_date: '2026-12-02',
      repeat: null,
    })
    expect(parse('Pay rent today')).toMatchObject({ due_date: TODAY })
    expect(parse('Groceries sat')).toMatchObject({ title: 'Groceries', due_date: '2026-12-05' })
    expect(parse('Report Tuesday')).toMatchObject({ due_date: TODAY })
  })

  it('makes a repeating to-do from days without a time', () => {
    expect(parse('Water plants mon thu')).toEqual({
      kind: 'todo',
      title: 'Water plants',
      due_date: '2026-12-03',
      repeat: { type: 'weekly', days: [0, 3] },
    })
    expect(parse('Stretch daily')).toMatchObject({ repeat: { type: 'daily' } })
  })

  it('keeps plain text and lone numbers as the title', () => {
    expect(parse('  Read 20 pages  ')).toEqual({
      kind: 'todo',
      title: 'Read 20 pages',
      due_date: TODAY,
      repeat: null,
    })
  })

  it('keeps a time without days in the to-do title', () => {
    expect(parse('Dentist 3pm tomorrow')).toEqual({
      kind: 'todo',
      title: 'Dentist 3pm',
      due_date: '2026-12-02',
      repeat: null,
    })
  })

  it('does not match day names inside words', () => {
    expect(parse('Sunday roast prep')).toMatchObject({
      title: 'roast prep',
      due_date: '2026-12-06',
    })
    expect(parse('Monitor setup')).toMatchObject({ title: 'Monitor setup', due_date: TODAY })
  })

  it('returns null when nothing is left for a title', () => {
    expect(parse('   ')).toBeNull()
    expect(parse('6pm mon-fri')).toBeNull()
  })
})
