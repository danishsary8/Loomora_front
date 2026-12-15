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
