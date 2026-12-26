import { resolveScene } from './landscape'

describe('landscape', () => {
  it('uses local daylight periods at the hour boundaries', () => {
    expect([0, 4, 5, 9, 10, 16, 17, 19, 20, 23].map((hour) => resolveScene('auto', hour))).toEqual([
      'night',
      'night',
      'dawn',
      'dawn',
      'day',
      'day',
      'dusk',
      'dusk',
      'night',
      'night',
    ])
  })
  it('honours an explicit scene across the day', () => {
    expect(resolveScene('dusk', 7)).toBe('dusk')
    expect(resolveScene('day', 23)).toBe('day')
  })
})
