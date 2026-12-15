import { accountDataApi, useSession, type ImportBody } from '@/lib/api'
import { API, http, HttpResponse, makeTokenResponse, server } from '@/test/apiMocks'
import { acknowledgeImport } from '@/test/importBackend'
import { GuestDatabase } from './db'
import { GuestDailyIntentionRepository } from './GuestDailyIntentionRepository'
import { GuestFocusSessionRepository } from './GuestFocusSessionRepository'
import { GuestScheduleRepository } from './GuestScheduleRepository'
import { GuestTodoRepository } from './GuestTodoRepository'
import { GuestTrackerRepository } from './GuestTrackerRepository'
import { saveGuestPlan, type GuestStorage } from './saveGuestPlan'

const WALK = '0f5a3c1e-2b4d-4e6f-8a9b-0c1d2e3f4a5b'
const READ = '1a6b4d2f-3c5e-4f70-9b8c-1d2e3f4a5b6c'

let db: GuestDatabase
let trackers: GuestTrackerRepository
let guest: GuestStorage
let calls: ImportBody[]

function acceptImports(reply: (body: ImportBody) => unknown = acknowledgeImport) {
  server.use(
    http.post(`${API}/import`, async ({ request }) => {
      const body = (await request.json()) as ImportBody
      calls.push(body)
      return HttpResponse.json({ data: reply(body) })
    }),
  )
}

async function fillTrackers() {
  await trackers.saveLog('2026-12-14', { water_glasses: 6, mood: 'good', energy: 4 })
  await trackers.saveLog('2026-12-15', { water_glasses: 2, mood: null, energy: null })
  await trackers.saveHabits(
    [
      { id: WALK, title: 'Walk' },
      { id: READ, title: 'Read' },
    ],
    '2026-12-15',
  )
  await trackers.setHabitDone(WALK, '2026-12-14', true)
  await trackers.setHabitDone(READ, '2026-12-15', true)
}

beforeEach(() => {
  db = new GuestDatabase(`test-${crypto.randomUUID()}`)
  trackers = new GuestTrackerRepository(db)
  guest = {
    todos: new GuestTodoRepository({ db }),
    schedule: new GuestScheduleRepository({ db }),
    intentions: new GuestDailyIntentionRepository(db),
    focusSessions: new GuestFocusSessionRepository({ db }),
    trackers,
  }
  calls = []
  useSession.getState().signIn(makeTokenResponse())
})

afterEach(() => db.delete())

describe('saving a guest plan with trackers (B-063)', () => {
  it('sends day logs, habits in order and their ticks, then clears them from the device', async () => {
    await fillTrackers()
    acceptImports()

    await expect(saveGuestPlan(guest, accountDataApi)).resolves.toBe(true)

    expect(calls).toHaveLength(1)
    expect(calls[0]?.day_logs).toEqual([
      { date: '2026-12-14', water_glasses: 6, mood: 'good', energy: 4 },
      { date: '2026-12-15', water_glasses: 2, mood: null, energy: null },
    ])
    expect(calls[0]?.habits).toEqual([
      { id: WALK, title: 'Walk' },
      { id: READ, title: 'Read' },
    ])
    expect(calls[0]?.habit_checks).toEqual(
      expect.arrayContaining([
        { habit_id: WALK, date: '2026-12-14' },
        { habit_id: READ, date: '2026-12-15' },
      ]),
    )
    expect(await trackers.listHabits('2026-12-15')).toEqual([])
    expect(await trackers.getLog('2026-12-14')).toEqual({
      water_glasses: 0,
      mood: null,
      energy: null,
    })
  })

  it('moves a plan that has only trackers', async () => {
    await trackers.saveLog('2026-12-15', { water_glasses: 3, mood: null, energy: null })
    acceptImports()

    await expect(saveGuestPlan(guest, accountDataApi)).resolves.toBe(true)
    expect(calls[0]?.day_logs).toHaveLength(1)
  })

  it('keeps the trackers on the device when the import fails', async () => {
    await fillTrackers()
    server.use(
      http.post(`${API}/import`, () => HttpResponse.json({ message: 'Down' }, { status: 503 })),
    )

    await expect(saveGuestPlan(guest, accountDataApi)).rejects.toThrow()
    expect(await trackers.listHabits('2026-12-15')).toHaveLength(2)
    expect((await trackers.getLog('2026-12-14')).water_glasses).toBe(6)
  })

  it('keeps the trackers when the reply does not count them', async () => {
    await fillTrackers()
    acceptImports((body) => {
      const { day_logs, ...reply } = acknowledgeImport(body) as Record<string, unknown>
      void day_logs
      return reply
    })

    await expect(saveGuestPlan(guest, accountDataApi)).rejects.toThrow()
    expect(await trackers.listHabits('2026-12-15')).toHaveLength(2)
  })

  it('sends no tracker lists when the guest has none', async () => {
    await guest.todos.create({ title: 'Read', due_date: '2026-12-15' })
    acceptImports()

    await saveGuestPlan(guest, accountDataApi)
    expect(calls[0]).not.toHaveProperty('day_logs')
    expect(calls[0]).not.toHaveProperty('habits')
    expect(calls[0]).not.toHaveProperty('habit_checks')
  })
})

describe('GuestTrackerRepository.clearImported', () => {
  it('keeps what changed after the snapshot', async () => {
    await fillTrackers()
    const snapshot = await trackers.exportAll()
    await trackers.saveLog('2026-12-15', { water_glasses: 5, mood: 'bright', energy: null })
    await trackers.saveHabits(
      [
        { id: WALK, title: 'Walk outside' },
        { id: READ, title: 'Read' },
      ],
      '2026-12-15',
    )

    await trackers.clearImported(snapshot)

    expect(await trackers.getLog('2026-12-15')).toEqual({
      water_glasses: 5,
      mood: 'bright',
      energy: null,
    })
    expect((await trackers.getLog('2026-12-14')).water_glasses).toBe(0)
    expect(await trackers.listHabits('2026-12-15')).toEqual([
      { id: WALK, title: 'Walk outside', done: false },
    ])
  })
})
