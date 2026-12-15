import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TrackerStats } from '@/features/trackers/types'
import { useSession } from '@/lib/api'
import { toLocalDate } from '@/lib/date'
import { GuestScheduleRepository } from '@/lib/storage'
import { GuestTrackerRepository } from '@/lib/storage/GuestTrackerRepository'
import { API, http, HttpResponse, makeTokenResponse, makeUser, server } from '@/test/apiMocks'
import { createTestRepository, renderRoute } from '@/test/renderRoute'

const today = toLocalDate()

function renderGuestInsights() {
  const { db, repo } = createTestRepository()
  return {
    db,
    trackers: new GuestTrackerRepository(db),
    render: () => renderRoute('/insights', repo, new GuestScheduleRepository({ db }), db),
  }
}

describe('Insights trackers card', () => {
  it('shows a guest the water chart and the range in numbers, even with no to-dos', async () => {
    const guest = renderGuestInsights()
    const habitId = crypto.randomUUID()
    await guest.trackers.saveHabits([{ id: habitId, title: 'Walk' }], today)
    await guest.trackers.setHabitDone(habitId, today, true)
    await guest.trackers.saveLog(today, { water_glasses: 9, mood: 'good', energy: 4 })
    guest.render()

    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    expect(card.getByRole('img', { name: /Water per day/ })).toBeInTheDocument()
    expect(card.getByText('9 glasses a day')).toBeInTheDocument()
    expect(card.getByText('1 day at the goal of 8')).toBeInTheDocument()
    expect(card.getByText('4 of 5 on average')).toBeInTheDocument()
    expect(card.getByText('Mostly Good')).toBeInTheDocument()
    expect(card.getByText(/^1 of \d+ done$/)).toBeInTheDocument()
    // The empty state for to-dos and focus still shows; the trackers card does not depend on it.
    expect(screen.getByText('No activity in this range yet')).toBeInTheDocument()
  })

  it('has a table view of the same numbers', async () => {
    const guest = renderGuestInsights()
    await guest.trackers.saveLog(today, { water_glasses: 3, mood: null, energy: 2 })
    guest.render()

    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    await userEvent.click(card.getByText('Show as a table'))
    const table = card.getByRole('table', { name: 'Trackers by day' })
    const row = within(table)
      .getAllByRole('row')
      .find((r) => within(r).queryByText('3'))
    if (!row) throw new Error('No table row shows 3 glasses')
    expect(within(row).getByText('2')).toBeInTheDocument()
  })

  it('shows no habit count in the table for someone with no habits', async () => {
    const guest = renderGuestInsights()
    await guest.trackers.saveLog(today, { water_glasses: 3, mood: 'good', energy: 2 })
    guest.render()

    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    await userEvent.click(card.getByText('Show as a table'))
    const table = within(card.getByRole('table', { name: 'Trackers by day' }))
    const habitsColumn = table
      .getAllByRole('columnheader')
      .findIndex((cell) => cell.textContent === 'Habits')
    const cells = table
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[habitsColumn - 1]?.textContent)
    expect(cells.length).toBeGreaterThan(0)
    expect(new Set(cells)).toEqual(new Set(['–']))
  })

  it('stays out of the way when nothing was tracked', async () => {
    renderGuestInsights().render()
    expect(await screen.findByText('No activity in this range yet')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Trackers' })).not.toBeInTheDocument()
  })

  it('reads an account from GET /stats/trackers', async () => {
    useSession.getState().signIn(makeTokenResponse(makeUser({ timezone: 'UTC' })))
    server.use(
      http.get(`${API}/stats/trackers`, ({ request }) => {
        const url = new URL(request.url)
        const from = url.searchParams.get('from') ?? ''
        const stats: TrackerStats = {
          from,
          to: url.searchParams.get('to') ?? '',
          habits_total: 0,
          days: [
            {
              date: from,
              water_glasses: 6,
              mood: 'bright',
              energy: null,
              habits_done: 0,
            },
          ],
        }
        return HttpResponse.json({ data: stats })
      }),
    )
    renderRoute('/insights')

    const card = within(await screen.findByRole('region', { name: 'Trackers' }))
    expect(card.getByText('6 glasses a day')).toBeInTheDocument()
    expect(card.getByText('Mostly Bright')).toBeInTheDocument()
  })
})
