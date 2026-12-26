import { suggest, valid, swap, readPlan } from './plan'
import { calendarBlocks, primary } from './calendar'

describe('day plan', () => {
  it('skips overlapping commitments and keeps a break between adjacent sessions', () => {
    const slots = suggest(
      ['a', 'b', 'c'],
      [
        { start: 550, end: 590 },
        { start: 530, end: 570 },
      ],
      501,
      25,
    )
    expect(slots.map((s) => s.start)).toEqual([505, 590, 620])
    expect(swap(slots, 'a', 'b').map((s) => s.id)).toEqual(['b', 'a', 'c'])
    expect(slots[0]?.id).toBe('a')
  })
  it('declines overflow, double bookings and corrupt storage', () => {
    expect(suggest(['a'], [], 1430, 25)).toEqual([])
    const a = { id: 'one', start: 450, end: 475 }
    expect(valid([a, { ...a, id: 'two' }], [])).toBe(false)
    expect(valid([a], [{ start: 475, end: 500 }])).toBe(true)
    expect(valid([a], [{ start: 470, end: 500 }])).toBe(false)
    localStorage.setItem('plan-test', '[null]')
    expect(readPlan('plan-test')).toEqual([])
    localStorage.removeItem('plan-test')
  })
  it('converts overnight calendar events in the planning time zone and ignores free events', () => {
    const e = {
      id: 'x',
      start: { dateTime: '2026-12-25T16:30:00Z' },
      end: { dateTime: '2026-12-25T18:00:00Z' },
    }
    expect(
      calendarBlocks(
        [e, { ...e, transparency: 'transparent' }],
        '2026-12-26',
        'Asia/Phnom_Penh',
        new Set(),
      ),
    ).toEqual([{ start: 0, end: 60 }])
    expect(
      calendarBlocks(
        [{ ...e, start: { date: '2026-12-26' }, end: { date: '2026-12-27' } }],
        '2026-12-26',
        'UTC',
        new Set(),
      ),
    ).toEqual([{ start: 0, end: 1440 }])
  })
  it('updates previously published sessions without posting duplicates', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) })
    vi.stubGlobal('fetch', request)
    try {
      await primary('test', new AbortController().signal).publish(
        { id: 'a', start: 600, end: 625 },
        'Read',
        '2026-12-26',
        'UTC',
        'existing',
      )
      expect(request).toHaveBeenCalledWith(
        expect.stringMatching(/events\/existing$/),
        expect.objectContaining({ method: 'PATCH', body: expect.stringContaining('10:25:00') }),
      )
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

it('stops if Calendar repeats a pagination token', async () => {
  const fetchPage = vi
    .fn()
    .mockImplementation(async () => Response.json({ items: [], nextPageToken: 'repeated' }))
  vi.stubGlobal('fetch', fetchPage)
  try {
    const calendar = primary('test-token', new AbortController().signal)
    await expect(calendar.list('2026-10-01')).rejects.toThrow('pagination did not advance')
    expect(fetchPage).toHaveBeenCalledTimes(2)
  } finally {
    vi.unstubAllGlobals()
  }
})
