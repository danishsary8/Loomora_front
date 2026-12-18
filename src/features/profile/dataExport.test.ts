import type { ImportBody } from '@/lib/api'
import { readGuestPlan, saveGuestPlan, type GuestStorage } from '@/lib/storage'
import { GuestDatabase } from '@/lib/storage/db'
import { GuestDailyIntentionRepository } from '@/lib/storage/GuestDailyIntentionRepository'
import { GuestFocusSessionRepository } from '@/lib/storage/GuestFocusSessionRepository'
import { GuestNoteRepository } from '@/lib/storage/GuestNoteRepository'
import { GuestScheduleRepository } from '@/lib/storage/GuestScheduleRepository'
import { GuestTodoRepository } from '@/lib/storage/GuestTodoRepository'
import { GuestTrackerRepository } from '@/lib/storage/GuestTrackerRepository'
import { acknowledgeImport } from '@/test/importBackend'
import { buildGuestExport, downloadJson, exportFileName } from './dataExport'

// The required keys of `DataExport` in docs/openapi.yaml, in the order the API sends them.
const EXPORT_KEYS = [
  'app',
  'format_version',
  'exported_at',
  'account',
  'todos',
  'schedule_items',
  'exceptions',
  'checkins',
  'focus_sessions',
  'notes',
  'daily_intentions',
  'day_logs',
  'habits',
  'habit_checks',
  'feedback',
]
const WALK = '0f5a3c1e-2b4d-4e6f-8a9b-0c1d2e3f4a5b'
const NOW = new Date('2026-12-18T09:30:00.000Z')

async function fillPlan(guest: GuestStorage) {
  const todo = await guest.todos.create({ title: 'Read a chapter', due_date: '2026-12-18' })
  await guest.todos.setDone(todo.id, true)
  const item = await guest.schedule.create({
    title: 'Class',
    start_time: '09:00',
    end_time: '10:00',
    days: [0, 2],
    starts_on: '2026-12-14',
  })
  await guest.schedule.setCheckin(item.id, '2026-12-14', true)
  await guest.intentions.save('2026-12-18', 'Rest well\nCall home')
  await guest.notes?.create({ id: crypto.randomUUID(), title: 'Ideas', body: 'Plan the week' })
  await guest.trackers?.saveLog('2026-12-18', { water_glasses: 5, mood: 'good', energy: 4 })
  await guest.trackers?.saveHabits([{ id: WALK, title: 'Walk' }], '2026-12-18')
  await guest.trackers?.setHabitDone(WALK, '2026-12-18', true)
}

describe('the guest "Download my data" file', () => {
  let db: GuestDatabase
  let guest: GuestStorage

  beforeEach(() => {
    db = new GuestDatabase(`test-${crypto.randomUUID()}`)
    guest = {
      todos: new GuestTodoRepository({ db }),
      schedule: new GuestScheduleRepository({ db }),
      intentions: new GuestDailyIntentionRepository(db),
      focusSessions: new GuestFocusSessionRepository({ db }),
      notes: new GuestNoteRepository({ db }),
      trackers: new GuestTrackerRepository(db),
    }
  })

  afterEach(() => db.delete())

  it('has every key of the account file, with no account and no feedback', async () => {
    const file = buildGuestExport(await readGuestPlan(guest), NOW)

    expect(Object.keys(file)).toEqual(EXPORT_KEYS)
    expect(file).toMatchObject({
      app: 'Loomora',
      format_version: 1,
      exported_at: '2026-12-18T09:30:00.000Z',
      account: null,
      notes: [],
      day_logs: [],
      habits: [],
      habit_checks: [],
      feedback: [],
    })
  })

  it('holds the same rows that saving the plan to an account would send', async () => {
    await fillPlan(guest)
    const file = buildGuestExport(await readGuestPlan(guest), NOW)

    const sent: ImportBody[] = []
    await saveGuestPlan(guest, {
      importGuestData: async (body) => {
        sent.push(body)
        return acknowledgeImport(body)
      },
    })

    expect(sent).toHaveLength(1)
    expect(file).toEqual({
      app: 'Loomora',
      format_version: 1,
      exported_at: NOW.toISOString(),
      account: null,
      feedback: [],
      ...sent[0],
    })
    expect(file.daily_intentions).toEqual([
      { date: '2026-12-18', text: 'Rest well' },
      { date: '2026-12-18', text: 'Call home' },
    ])
    expect(file.habit_checks).toEqual([{ habit_id: WALK, date: '2026-12-18' }])
  })
})

describe('the export file name', () => {
  it('carries the local date', () => {
    expect(exportFileName('2026-12-18')).toBe('loomora-data-2026-12-18.json')
  })
})

describe('downloadJson', () => {
  it('saves pretty-printed JSON under the given name, then frees the link', async () => {
    vi.useFakeTimers()
    onTestFinished(() => {
      vi.useRealTimers()
    })
    let saved: Blob | undefined
    const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      saved = blob as Blob
      return 'blob:loomora'
    })
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('loomora-data-2026-12-18.json')
      expect(this.href).toBe('blob:loomora')
    })
    onTestFinished(() => {
      create.mockRestore()
      revoke.mockRestore()
      click.mockRestore()
    })

    downloadJson({ app: 'Loomora' }, 'loomora-data-2026-12-18.json')

    expect(click).toHaveBeenCalledOnce()
    expect(saved?.type).toBe('application/json')
    expect(await saved?.text()).toBe('{\n  "app": "Loomora"\n}')
    expect(document.querySelector('a[download]')).toBeNull()
    expect(revoke).not.toHaveBeenCalled()
    vi.advanceTimersByTime(10_000)
    expect(revoke).toHaveBeenCalledWith('blob:loomora')
  })
})
