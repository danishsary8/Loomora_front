import { webcrypto } from 'node:crypto'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProviders } from '@/app/AppProviders'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { GuestDatabase } from '@/lib/storage/db'
import { API, http, HttpResponse, makeTokenResponse, makeUser, server } from '@/test/apiMocks'
import { FocusPage } from './FocusPage'
import type { FocusSession, FocusSessionInput } from './types'

const endpoint = `${API}/focus-sessions`
const date = '2026-11-23'
const midnight = '2026-11-23T16:59:00Z'
let db: GuestDatabase

function session(overrides: Partial<FocusSession> = {}): FocusSession {
  return {
    id: crypto.randomUUID(),
    local_date: date,
    mode: 'stopwatch',
    end_reason: 'ended_early',
    started_at: midnight,
    ended_at: '2026-11-23T17:09:00Z',
    created_at: '2026-11-23T17:09:00Z',
    focus_ms: 4_500,
    break_ms: 0,
    paused_ms: 595_500,
    planned_focus_ms: null,
    todo_id: null,
    schedule_item_id: null,
    label: null,
    segments: [
      { type: 'focus', started_at: midnight, ended_at: '2026-11-23T17:09:00Z', active_ms: 4_500 },
    ],
    laps: null,
    ...overrides,
  }
}

function signIn(token = '1|history-owner') {
  useSession.getState().signIn({
    ...makeTokenResponse(makeUser({ id: token, timezone: 'Asia/Phnom_Penh' })),
    token,
  })
}

function openHistory() {
  const view = render(
    <AppProviders guestDatabase={db}>
      <FocusPage />
    </AppProviders>,
  )
  return { ...view, history: within(screen.getByRole('region', { name: 'Focus history' })) }
}

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
  db = new GuestDatabase(crypto.randomUUID())
  server.use(
    http.get(`${API}/todos`, () => HttpResponse.json({ data: [] })),
    http.get(`${API}/schedule/items`, () => HttpResponse.json({ data: [] })),
  )
})

afterEach(async () => {
  act(() => onlineManager.setOnline(true))
  vi.unstubAllGlobals()
  await db.delete()
})

it('shows whole seconds once a duration reaches a minute', async () => {
  signIn()
  const long = session({ focus_ms: 30 * 60_000 + 7_406 })
  server.use(http.get(endpoint, () => HttpResponse.json({ data: [long] })))

  const { history } = openHistory()
  fireEvent.change(history.getByLabelText('Session date'), { target: { value: date } })
  const [row] = await history.findAllByRole('listitem')
  expect(row).toHaveTextContent('30 min, 7 sec')
  expect(row).not.toHaveTextContent('7.406')
  expect(history.getByText('Full-day focus total').nextElementSibling).toHaveTextContent(
    '30 min, 7 sec',
  )
})

it('orders distinct saved sessions by instant and totals only their actual focus time', async () => {
  signIn()
  const later = session({ label: 'Reading' })
  const earlier = session({
    mode: 'countdown',
    end_reason: 'completed',
    started_at: '2026-11-23T18:00:00+07:00',
    focus_ms: 60_500,
    planned_focus_ms: 300_000,
    break_ms: 300_000,
    paused_ms: 30_000,
    schedule_item_id: crypto.randomUUID(),
  })
  server.use(
    http.get(endpoint, ({ request }) =>
      HttpResponse.json({
        data: new URL(request.url).searchParams.get('date') === date ? [later, earlier, later] : [],
      }),
    ),
  )

  const { history } = openHistory()
  const field = history.getByLabelText('Session date')
  fireEvent.change(field, { target: { value: date } })
  const rows = await history.findAllByRole('listitem')
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent('Countdown')
  expect(rows[0]).toHaveTextContent('Completed')
  expect(rows[0]).toHaveTextContent('18:00')
  expect(rows[0]).toHaveTextContent('Schedule item unavailable')
  expect(rows[1]).toHaveTextContent('Stopwatch')
  expect(rows[1]).toHaveTextContent('Ended early')
  expect(rows[1]).toHaveTextContent('23:59')
  expect(rows[1]).toHaveTextContent('Reading')
  expect(rows[1]).toHaveTextContent('4.5 sec')
  expect(history.getByText('1 min, 5 sec')).toBeVisible()

  fireEvent.change(field, { target: { value: '2026-11-24' } })
  expect(await history.findByText('No saved Focus sessions for this date.')).toBeVisible()
  expect(history.queryByText(/Reading/)).not.toBeInTheDocument()
  expect(history.queryByText('Full-day focus total')).not.toBeInTheDocument()
  expect(history.queryByRole('searchbox', { name: 'Search sessions' })).not.toBeInTheDocument()
})

it('shows only the active owner’s history and ignores a previous account’s delayed response', async () => {
  await db.focus_sessions.add(session({ label: 'Device record' }))
  let finishRequest!: () => void
  const waiting = new Promise<void>((resolve) => {
    finishRequest = resolve
  })
  let firstStarted!: () => void
  const started = new Promise<void>((resolve) => {
    firstStarted = resolve
  })
  server.use(
    http.get(endpoint, async ({ request }) => {
      if (new URL(request.url).searchParams.get('date') !== date)
        return HttpResponse.json({ data: [] })
      if (request.headers.get('Authorization') === 'Bearer 1|history-owner') {
        firstStarted()
        await waiting
        return HttpResponse.json({ data: [session({ label: 'Private account record' })] })
      }
      return HttpResponse.json({ data: [session({ label: 'Other account record' })] })
    }),
  )
  const { history } = openHistory()
  const selectDate = () =>
    fireEvent.change(history.getByLabelText('Session date'), { target: { value: date } })
  selectDate()
  expect(await history.findByText(/Device record/)).toBeVisible()
  fireEvent.change(history.getByRole('searchbox', { name: 'Search sessions' }), {
    target: { value: 'Device' },
  })
  const modes = history.getByRole('group', { name: 'Timer mode' })
  fireEvent.click(within(modes).getByRole('radio', { name: 'Stopwatch' }))
  act(() => signIn())
  // Filters reset on account switch, so they hide until the new owner's sessions load.
  expect(history.queryByRole('searchbox', { name: 'Search sessions' })).not.toBeInTheDocument()
  expect(history.queryByRole('group', { name: 'Timer mode' })).not.toBeInTheDocument()
  selectDate()
  await started
  expect(history.queryByText(/Device record/)).not.toBeInTheDocument()
  expect(history.getByText('Loading Focus history…')).toBeVisible()
  act(() => signIn('2|history-other'))
  selectDate()
  expect(await history.findByText(/Other account record/)).toBeVisible()
  await act(async () => finishRequest())
  expect(history.queryByText(/Private account record/)).not.toBeInTheDocument()
  act(() => useSession.getState().signOut())
  selectDate()
  expect(await history.findByText(/Device record/)).toBeVisible()
  expect(history.queryByText(/Other account record/)).not.toBeInTheDocument()
})

it('offers retry after a history error and loads the chosen date when the account reconnects', async () => {
  const user = userEvent.setup()
  signIn()
  onlineManager.setOnline(false)
  let fail = true
  server.use(
    http.get(endpoint, ({ request }) => {
      if (fail) return new HttpResponse(null, { status: 503 })
      return HttpResponse.json({
        data:
          new URL(request.url).searchParams.get('date') === date
            ? [session({ label: 'After retry' })]
            : [],
      })
    }),
  )
  const { history } = openHistory()
  fireEvent.change(history.getByLabelText('Session date'), { target: { value: date } })
  expect(await history.findByText('Focus history is unavailable offline.')).toBeVisible()
  act(() => onlineManager.setOnline(true))
  expect(await history.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(
    'Could not load Focus history.',
  )
  fail = false
  await user.click(history.getByRole('button', { name: 'Try again' }))
  expect(await history.findByText(/After retry/)).toBeVisible()
})

it('refreshes a first history load that was still in flight when a new session was saved', async () => {
  const user = userEvent.setup()
  signIn()
  let releaseRead!: () => void
  const staleRead = new Promise<void>((resolve) => {
    releaseRead = resolve
  })
  let startRead!: () => void
  const reading = new Promise<void>((resolve) => {
    startRead = resolve
  })
  let saved: FocusSession | undefined
  server.use(
    http.get(endpoint, async () => {
      if (saved) return HttpResponse.json({ data: [saved] })
      startRead()
      await staleRead
      return HttpResponse.json({ data: [] })
    }),
    http.post(endpoint, async ({ request }) => {
      const payload = (await request.json()) as FocusSessionInput
      const segment = payload.segments[0]
      if (!segment) return new HttpResponse(null, { status: 422 })
      saved = session({
        id: payload.id,
        local_date: toLocalDate(new Date(payload.started_at), 'Asia/Phnom_Penh'),
        started_at: payload.started_at,
        ended_at: payload.ended_at,
        end_reason: payload.end_reason,
        segments: payload.segments,
        focus_ms: segment.active_ms,
      })
      return HttpResponse.json({ data: saved }, { status: 201 })
    }),
  )
  const { history } = openHistory()
  try {
    await reading
    await user.click(await screen.findByRole('button', { name: 'Stopwatch' }))
    await user.click(screen.getByRole('button', { name: 'Start' }))
    await screen.findByRole('button', { name: 'Pause' })
    const finish = screen.getByRole('button', { name: 'Finish' })
    await waitFor(() => expect(finish).toHaveAttribute('aria-disabled', 'false'))
    await user.click(finish)
    expect(await history.findByRole('listitem')).toHaveTextContent('Completed')
  } finally {
    await act(async () => releaseRead())
  }
})

it('resolves supported plan titles for an older account session using existing plan queries', async () => {
  signIn()
  const past = '2026-01-05'
  const today = toLocalDate(new Date(), 'Asia/Phnom_Penh')
  const todo = { id: crypto.randomUUID(), title: 'Read book' }
  const schedule = { id: crypto.randomUUID(), title: 'Morning work' }
  const startedAt = '2026-01-05T16:59:00Z'
  const endedAt = '2026-01-05T17:09:00Z'
  const record = {
    local_date: past,
    started_at: startedAt,
    ended_at: endedAt,
    created_at: endedAt,
    segments: [
      { type: 'focus' as const, started_at: startedAt, ended_at: endedAt, active_ms: 4_500 },
    ],
  }
  const saved = [
    session({ ...record, todo_id: todo.id }),
    session({ ...record, schedule_item_id: schedule.id }),
  ]
  server.use(
    http.get(endpoint, ({ request }) =>
      HttpResponse.json({
        data: new URL(request.url).searchParams.get('date') === past ? saved : [],
      }),
    ),
    http.get(`${API}/todos`, ({ request }) =>
      new URL(request.url).searchParams.get('date') === today
        ? HttpResponse.json({ data: [todo] })
        : new HttpResponse(null, { status: 422 }),
    ),
    http.get(`${API}/schedule/items`, () => HttpResponse.json({ data: [schedule] })),
  )
  const { history } = openHistory()
  fireEvent.change(history.getByLabelText('Session date'), { target: { value: past } })
  await waitFor(() => {
    expect(history.getByText(/Read book/)).toBeVisible()
    expect(history.getByText(/Morning work/)).toBeVisible()
  })
  const search = history.getByRole('searchbox', { name: 'Search sessions' })
  await userEvent.type(search, 'rEAd bOOK')
  expect(history.getByRole('listitem')).toHaveTextContent('Read book')
  await userEvent.clear(search)
  await userEvent.type(search, 'MORNING')
  expect(history.getByRole('listitem')).toHaveTextContent('Morning work')
})

it('combines date-local search and mode filters on offline guest history', async () => {
  const user = userEvent.setup()
  const countdown = session({ mode: 'countdown', label: 'Reading sprint', focus_ms: 12_000 })
  const stopwatch = session({ label: 'Reading review \u039f\u03a3 [notes]', focus_ms: 8_000 })
  const older = session({ local_date: '2026-11-22', label: 'Reading yesterday' })
  await db.focus_sessions.bulkAdd([countdown, stopwatch, older])
  onlineManager.setOnline(false)
  const { history } = openHistory()
  const dateField = history.getByLabelText('Session date')
  fireEvent.change(dateField, { target: { value: date } })
  expect(await history.findAllByRole('listitem')).toHaveLength(2)
  expect(history.getByText('Full-day focus total')).toBeVisible()
  expect(history.getByText('20 sec')).toBeVisible()

  const modes = history.getByRole('group', { name: 'Timer mode' })
  const all = within(modes).getByRole('radio', { name: 'All' })
  const search = history.getByRole('searchbox', { name: 'Search sessions' })
  const clear = history.getByRole('button', { name: 'Clear filters' })
  expect(all).toBeChecked()
  expect(clear).toBeDisabled()
  await user.click(within(modes).getByRole('radio', { name: 'Countdown' }))
  expect(history.getByRole('listitem')).toHaveTextContent('Reading sprint')
  await user.click(within(modes).getByRole('radio', { name: 'Stopwatch' }))
  expect(history.getByRole('listitem')).toHaveTextContent('Reading review')
  await user.type(search, '  READING  ')
  expect(history.getByRole('listitem')).toHaveTextContent('Reading review')
  await user.clear(search)
  await user.type(search, '\u03a3 [[notes]')
  expect(history.getByRole('listitem')).toHaveTextContent('Reading review')
  await user.clear(search)
  await user.type(search, 'reading')

  const status = history.getByRole('status')
  fireEvent.change(dateField, { target: { value: '2026-11-22' } })
  expect(await history.findByText(/Reading yesterday/)).toBeVisible()
  expect(history.getByRole('status')).toBe(status)
  fireEvent.change(dateField, { target: { value: date } })
  expect(await history.findByText(/Reading review/)).toBeVisible()
  await user.clear(search)
  await user.type(search, 'sprint')
  expect(history.getByRole('status')).toHaveTextContent('No sessions match your filters.')
  expect(history.queryByRole('listitem')).not.toBeInTheDocument()
  expect(history.getByText('20 sec')).toBeVisible()

  clear.focus()
  await user.keyboard('{Enter}')
  expect(search).toHaveFocus()
  expect(search).toHaveValue('')
  expect(all).toBeChecked()
  expect(dateField).toHaveValue(date)
  expect(history.getAllByRole('listitem')).toHaveLength(2)
  expect(await db.focus_sessions.count()).toBe(3)
})

describe('Focus History delete and undo (F-R3-14)', () => {
  it('deletes an account session after 204 confirmation, updates total, preserves filters, and restores on Undo', async () => {
    const user = userEvent.setup()
    signIn()
    const target = session({
      mode: 'countdown',
      end_reason: 'completed',
      label: 'Deep reading',
      focus_ms: 60_000,
    })
    const kept = session({
      mode: 'stopwatch',
      end_reason: 'completed',
      started_at: '2026-11-23T17:10:00Z',
      label: 'Quick sprint',
      focus_ms: 15_000,
    })
    let rows = [target, kept]
    let deleteCalls = 0
    let restoreCalls = 0
    server.use(
      http.get(endpoint, ({ request }) =>
        HttpResponse.json({
          data: new URL(request.url).searchParams.get('date') === date ? rows : [],
        }),
      ),
      http.delete(`${endpoint}/:id`, ({ params }) => {
        deleteCalls += 1
        rows = rows.filter((row) => row.id !== params.id)
        return new HttpResponse(null, { status: 204 })
      }),
      http.post(`${endpoint}/:id/restore`, ({ params }) => {
        restoreCalls += 1
        if (params.id === target.id) {
          rows = [target, ...rows.filter((row) => row.id !== target.id)]
          return HttpResponse.json({ data: target }, { status: 200 })
        }
        return new HttpResponse(null, { status: 404 })
      }),
    )

    const { history } = openHistory()
    fireEvent.change(history.getByLabelText('Session date'), { target: { value: date } })
    expect(await history.findAllByRole('listitem')).toHaveLength(2)
    expect(history.getByText('1 min, 15 sec')).toBeVisible()

    // Apply a filter before deleting to ensure filters survive delete and undo.
    await user.type(history.getByRole('searchbox', { name: 'Search sessions' }), 'Deep')
    expect(history.getAllByRole('listitem')).toHaveLength(1)

    await user.click(history.getByRole('button', { name: /Delete session from/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Focus session?' })
    expect(within(dialog).getByText(/Deep reading/)).toBeVisible()
    await user.click(within(dialog).getByRole('button', { name: 'Delete session' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(deleteCalls).toBe(1)
    expect(history.queryByRole('listitem')).not.toBeInTheDocument()
    expect(history.getByText('15 sec')).toBeVisible()
    expect(history.getByRole('searchbox', { name: 'Search sessions' })).toHaveValue('Deep')

    const undoButton = await screen.findByRole('button', { name: 'Undo' })
    expect(screen.getByText('Focus session deleted.')).toBeVisible()
    await user.click(undoButton)

    expect(await history.findByText(/Deep reading/)).toBeVisible()
    expect(restoreCalls).toBe(1)
    expect(history.getByText('1 min, 15 sec')).toBeVisible()
    expect(history.getByRole('searchbox', { name: 'Search sessions' })).toHaveValue('Deep')
  })

  it('shows expired message on 410 restore and prevents double delete submission while failing safely', async () => {
    const user = userEvent.setup()
    signIn()
    const target = session({ label: 'Expired sample', focus_ms: 10_000 })
    let failDelete = true
    let deleted = false
    let deleteCount = 0
    let releaseDelete!: () => void
    let deleteGate = new Promise<void>((resolve) => {
      releaseDelete = resolve
    })

    server.use(
      http.get(endpoint, ({ request }) =>
        HttpResponse.json({
          data: new URL(request.url).searchParams.get('date') === date && !deleted ? [target] : [],
        }),
      ),
      http.delete(`${endpoint}/:id`, async () => {
        deleteCount += 1
        await deleteGate
        if (failDelete) return new HttpResponse(null, { status: 500 })
        deleted = true
        return new HttpResponse(null, { status: 204 })
      }),
      http.post(`${endpoint}/:id/restore`, () =>
        HttpResponse.json({ message: 'The undo deadline has expired.' }, { status: 410 }),
      ),
    )

    const { history } = openHistory()
    fireEvent.change(history.getByLabelText('Session date'), { target: { value: date } })
    expect(await history.findByText(/Expired sample/)).toBeVisible()

    await user.click(history.getByRole('button', { name: /Delete session from/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Focus session?' })
    const confirm = within(dialog).getByRole('button', { name: 'Delete session' })

    const clickPromise = user.click(confirm)
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Deleting…' })).toBeDisabled(),
    )
    // Second click while in-flight cannot fire a duplicate DELETE.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Deleting…' }))
    releaseDelete()
    await clickPromise

    expect(deleteCount).toBe(1)
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Could not delete this Focus session. Try again.',
    )
    // Session stays in active History after failed delete.
    expect(history.getByText(/Expired sample/)).toBeVisible()

    // Succeed on retry, then hit 410 on Undo.
    failDelete = false
    deleteGate = Promise.resolve()
    await user.click(within(dialog).getByRole('button', { name: 'Delete session' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(history.queryByText(/Expired sample/)).not.toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(
      await screen.findByText('The undo window for this Focus session has expired.'),
    ).toBeVisible()
    expect(history.queryByText(/Expired sample/)).not.toBeInTheDocument()
  })

  it('supports offline guest delete and undo parity and clears dialogs on session switch', async () => {
    const user = userEvent.setup()
    const guestSession = session({ label: 'Offline guest session', focus_ms: 25_000 })
    await db.focus_sessions.add(guestSession)
    onlineManager.setOnline(false)

    const { history } = openHistory()
    fireEvent.change(history.getByLabelText('Session date'), { target: { value: date } })
    expect(await history.findByText(/Offline guest session/)).toBeVisible()
    expect(history.getByText('Full-day focus total').nextElementSibling).toHaveTextContent('25 sec')

    await user.click(history.getByRole('button', { name: /Delete session from/i }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Focus session?' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete session' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(history.queryByText(/Offline guest session/)).not.toBeInTheDocument()
    expect(history.queryByText('Full-day focus total')).not.toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Undo' }))
    expect(await history.findByText(/Offline guest session/)).toBeVisible()
    expect(history.getByText('Full-day focus total').nextElementSibling).toHaveTextContent('25 sec')

    // Open delete confirmation then switch to an account: guest dialog closes cleanly.
    await user.click(history.getByRole('button', { name: /Delete session from/i }))
    expect(await screen.findByRole('dialog', { name: 'Delete Focus session?' })).toBeVisible()
    act(() => signIn())
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
