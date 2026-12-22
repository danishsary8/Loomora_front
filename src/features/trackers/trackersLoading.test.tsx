import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProviders } from '@/app/AppProviders'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { API, http, HttpResponse, makeTokenResponse, server } from '@/test/apiMocks'
import { createTestRepository } from '@/test/renderRoute'
import { DayTrackersCard } from './DayTrackersCard'
import { HabitsCard } from './HabitsCard'

const today = toLocalDate()

function gate() {
  let open = () => {}
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, opened }
}

function renderCard(card: 'trackers' | 'habits') {
  useSession.getState().signIn(makeTokenResponse())
  render(
    <AppProviders guestDatabase={createTestRepository().db}>
      {card === 'trackers' ? <DayTrackersCard date={today} /> : <HabitsCard date={today} />}
    </AppProviders>,
  )
}

// Every save sends the whole day or the whole list, so nothing may be saved before the
// saved values have loaded: a tap on a slow connection would overwrite them with blanks.
describe('tracker cards wait for an account to load', () => {
  it('keeps water, mood and energy until the day log has loaded', async () => {
    const loaded = gate()
    const saves: unknown[] = []
    server.use(
      http.get(`${API}/days/:date/log`, async ({ params }) => {
        await loaded.opened
        return HttpResponse.json({
          data: { date: params.date, water_glasses: 3, mood: 'bright', energy: 4 },
        })
      }),
      http.put(`${API}/days/:date/log`, async ({ request, params }) => {
        const body = (await request.json()) as Record<string, unknown>
        saves.push(body)
        return HttpResponse.json({ data: { date: params.date, ...body } })
      }),
    )
    renderCard('trackers')
    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    const add = card.getByRole('button', { name: 'Add a glass of water' })

    expect(add).toBeDisabled()
    expect(card.getByRole('button', { name: 'Okay' })).toBeDisabled()

    loaded.open()
    await waitFor(() => expect(add).toBeEnabled())
    expect(card.getByText('3 of 8 glasses')).toBeInTheDocument()
    await userEvent.click(add)
    await waitFor(() => expect(saves).toEqual([{ water_glasses: 4, mood: 'bright', energy: 4 }]))
  })

  it('does not offer to add a habit before the list has loaded', async () => {
    const loaded = gate()
    server.use(
      http.get(`${API}/habits`, async () => {
        await loaded.opened
        return HttpResponse.json({
          data: [{ id: crypto.randomUUID(), title: 'Walk', done: false }],
        })
      }),
    )
    renderCard('habits')
    const card = within(await screen.findByRole('region', { name: 'Habits' }))

    expect(card.queryByRole('textbox', { name: 'New habit' })).toBeNull()

    loaded.open()
    expect(await card.findByRole('checkbox', { name: 'Walk' })).toBeInTheDocument()
  })
})

// docs/05: every screen has an error state. Before, a failed load left dead controls or an
// empty card, and a failed save put the old value back without a word.
describe('tracker cards say when an account cannot be reached', () => {
  const habit = { id: crypto.randomUUID(), title: 'Walk', done: false }

  it('offers to load the day log again', async () => {
    let down = true
    server.use(
      http.get(`${API}/days/:date/log`, ({ params }) =>
        down
          ? new HttpResponse(null, { status: 500 })
          : HttpResponse.json({
              data: { date: params.date, water_glasses: 3, mood: null, energy: null },
            }),
      ),
    )
    renderCard('trackers')
    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    const retry = await card.findByRole('button', { name: 'Try again' }, { timeout: 8000 })
    expect(card.getByRole('alert')).toHaveTextContent('Could not load your trackers.')
    // Nothing is known, so no number may be claimed.
    expect(card.queryByText('0 of 8 glasses')).toBeNull()

    down = false
    await userEvent.click(retry)
    expect(await card.findByText('3 of 8 glasses')).toBeInTheDocument()
    expect(card.queryByRole('alert')).toBeNull()
  }, 15_000)

  it('offers to load the habits again', async () => {
    let down = true
    server.use(
      http.get(`${API}/habits`, () =>
        down ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ data: [habit] }),
      ),
    )
    renderCard('habits')
    const card = within(await screen.findByRole('region', { name: 'Habits' }))
    const retry = await card.findByRole('button', { name: 'Try again' }, { timeout: 8000 })
    expect(card.getByRole('alert')).toHaveTextContent('Could not load your habits.')

    down = false
    await userEvent.click(retry)
    expect(await card.findByRole('checkbox', { name: 'Walk' })).toBeInTheDocument()
    expect(card.queryByRole('alert')).toBeNull()
  }, 15_000)

  it('says when water was not saved', async () => {
    server.use(
      http.get(`${API}/days/:date/log`, ({ params }) =>
        HttpResponse.json({
          data: { date: params.date, water_glasses: 3, mood: null, energy: null },
        }),
      ),
      http.put(`${API}/days/:date/log`, () => new HttpResponse(null, { status: 500 })),
    )
    renderCard('trackers')
    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    await card.findByText('3 of 8 glasses')
    await userEvent.click(card.getByRole('button', { name: 'Add a glass of water' }))

    expect(await card.findByRole('alert')).toHaveTextContent('Could not save. Please try again.')
    expect(card.getByText('3 of 8 glasses')).toBeInTheDocument()
  })

  it('says when a tick was not saved', async () => {
    server.use(
      http.get(`${API}/habits`, () => HttpResponse.json({ data: [habit] })),
      http.put(`${API}/habits/:id/checks/:date`, () => new HttpResponse(null, { status: 500 })),
    )
    renderCard('habits')
    const card = within(await screen.findByRole('region', { name: 'Habits' }))
    await userEvent.click(await card.findByRole('checkbox', { name: 'Walk' }))

    expect(await card.findByRole('alert')).toHaveTextContent('Could not save. Please try again.')
    expect(card.getByRole('checkbox', { name: 'Walk' })).not.toBeChecked()
  })

  it('says when a new habit was not saved', async () => {
    server.use(
      http.get(`${API}/habits`, () => HttpResponse.json({ data: [] })),
      http.put(`${API}/habits`, () => new HttpResponse(null, { status: 500 })),
    )
    renderCard('habits')
    const card = within(await screen.findByRole('region', { name: 'Habits' }))
    await userEvent.type(await card.findByRole('textbox', { name: 'New habit' }), 'Read{Enter}')

    expect(await card.findByRole('alert')).toHaveTextContent('Could not save. Please try again.')
    expect(card.getByRole('textbox', { name: 'New habit' })).toHaveValue('Read')
  })
})
