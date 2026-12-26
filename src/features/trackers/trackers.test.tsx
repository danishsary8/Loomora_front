import { AppProviders } from '@/app/AppProviders'
import { useNow } from '@/lib/useNow'
import { DayTrackersCard } from './DayTrackersCard'
import { render, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { act } from 'react'
import userEvent from '@testing-library/user-event'
import { toLocalDate } from '@/lib/date'
import { GuestDatabase } from '@/lib/storage/db'
import { GuestTrackerRepository } from '@/lib/storage/GuestTrackerRepository'
import { renderRoute } from '@/test/renderRoute'

const today = toLocalDate()
let db: GuestDatabase
let repo: GuestTrackerRepository

beforeEach(() => {
  db = new GuestDatabase(`test-${crypto.randomUUID()}`)
  repo = new GuestTrackerRepository(db)
})

function TrackerHarness() {
  return <DayTrackersCard date={toLocalDate(useNow())} />
}

/** Mount the retained tracker component and wait for the saved log. */
async function openToday() {
  render(
    <AppProviders guestDatabase={db}>
      <TrackerHarness />
    </AppProviders>,
  )
  const card = await screen.findByRole('region', { name: 'Trackers' })
  await waitFor(() => expect(card).toHaveAttribute('aria-busy', 'false'))
  return card
}

describe('Daily trackers', () => {
  it('counts water up and down and saves it for today', async () => {
    const card = within(await openToday())
    expect(card.getByText('0 of 8 glasses')).toBeInTheDocument()
    expect(card.getByRole('button', { name: 'Remove a glass of water' })).toBeDisabled()

    await userEvent.click(card.getByRole('button', { name: 'Add a glass of water' }))
    await userEvent.click(card.getByRole('button', { name: 'Add a glass of water' }))
    await userEvent.click(card.getByRole('button', { name: 'Remove a glass of water' }))

    expect(card.getByText('1 of 8 glasses')).toBeInTheDocument()
    await waitFor(async () => expect((await repo.getLog(today)).water_glasses).toBe(1))
  })

  it('picks a mood and an energy level, and a second tap clears the pick', async () => {
    const card = within(await openToday())
    const mood = within(card.getByRole('group', { name: 'Mood' }))
    const energy = within(card.getByRole('group', { name: 'Energy' }))

    await userEvent.click(mood.getByRole('button', { name: 'Okay' }))
    await userEvent.click(energy.getByRole('button', { name: '2' }))
    expect(mood.getByRole('button', { name: 'Okay' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(async () =>
      expect(await repo.getLog(today)).toEqual({ water_glasses: 0, mood: 'okay', energy: 2 }),
    )

    await userEvent.click(mood.getByRole('button', { name: 'Okay' }))
    expect(mood.getByRole('button', { name: 'Okay' })).toHaveAttribute('aria-pressed', 'false')
    await waitFor(async () => expect((await repo.getLog(today)).mood).toBeNull())
  })

  it('keeps every quick tap', async () => {
    const card = within(await openToday())
    fireEvent.click(card.getByRole('button', { name: 'Add a glass of water' }))
    fireEvent.click(card.getByRole('button', { name: 'Add a glass of water' }))
    fireEvent.click(card.getByRole('button', { name: 'Low' }))
    await waitFor(async () =>
      expect(await repo.getLog(today)).toEqual({ water_glasses: 2, mood: 'low', energy: null }),
    )
    expect(card.getByText('2 of 8 glasses')).toBeInTheDocument()
  })

  it('works offline for a guest, since their data lives on the device', async () => {
    onlineManager.setOnline(false)
    try {
      const card = within(await openToday())
      await userEvent.click(card.getByRole('button', { name: 'Add a glass of water' }))
      await waitFor(async () => expect((await repo.getLog(today)).water_glasses).toBe(1))
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('shows what was saved before', async () => {
    await repo.saveLog(today, { water_glasses: 5, mood: 'bright', energy: 4 })
    const card = within(await openToday())
    expect(await card.findByText('5 of 8 glasses')).toBeInTheDocument()
    expect(card.getByRole('button', { name: 'Bright' })).toHaveAttribute('aria-pressed', 'true')
    expect(card.getByRole('button', { name: '4' })).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Daily trackers across midnight', () => {
  afterEach(() => vi.useRealTimers())

  it('saves to the new day when Today was left open overnight', async () => {
    const lateEvening = new Date(2026, 10, 19, 23, 59, 30)
    const nextMorning = new Date(2026, 10, 20, 7, 0, 0)
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(lateEvening)
    const card = within(await openToday())

    vi.setSystemTime(nextMorning)
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    const add = card.getByRole('button', { name: 'Add a glass of water' })
    await waitFor(() => expect(add).toBeEnabled())
    await userEvent.click(add)

    await waitFor(async () =>
      expect((await repo.getLog(toLocalDate(nextMorning))).water_glasses).toBe(1),
    )
    expect((await repo.getLog(toLocalDate(lateEvening))).water_glasses).toBe(0)
  })
})

describe('Today habits', () => {
  async function openHabits() {
    renderRoute('/today', undefined, undefined, db)
    return within(await screen.findByRole('region', { name: 'Habits' }))
  }

  it('adds habits, ticks one for today, and removes one', async () => {
    const card = await openHabits()
    expect(
      await card.findByText('Add a few small things you want to do every day.'),
    ).toBeInTheDocument()

    await userEvent.type(card.getByRole('textbox', { name: 'New habit' }), 'Up at 6:00{Enter}')
    await userEvent.type(card.getByRole('textbox', { name: 'New habit' }), 'Read a book{Enter}')
    await userEvent.click(card.getByRole('button', { name: 'Done editing habits' }))

    await userEvent.click(await card.findByRole('checkbox', { name: 'Read a book' }))
    expect(card.getByRole('checkbox', { name: 'Read a book' })).toBeChecked()
    expect(card.getByText('1 of 2')).toBeInTheDocument()
    await waitFor(async () =>
      expect(await repo.listHabits(today)).toMatchObject([
        { title: 'Up at 6:00', done: false },
        { title: 'Read a book', done: true },
      ]),
    )

    await userEvent.click(card.getByRole('button', { name: 'Edit habits' }))
    await userEvent.click(card.getByRole('button', { name: 'Remove “Up at 6:00”' }))
    await waitFor(async () =>
      expect(await repo.listHabits(today)).toMatchObject([{ title: 'Read a book', done: true }]),
    )
  })

  it('keeps every habit when two are added before the first one saves', async () => {
    const card = await openHabits()
    const input = await card.findByRole('textbox', { name: 'New habit' })
    for (const title of ['Stretch', 'Journal']) {
      fireEvent.change(input, { target: { value: title } })
      fireEvent.submit(input)
    }
    await waitFor(async () =>
      expect((await repo.listHabits(today)).map((habit) => habit.title)).toEqual([
        'Stretch',
        'Journal',
      ]),
    )
  })

  it('stops adding at the limit and explains why', async () => {
    await repo.saveHabits(
      Array.from({ length: 10 }, (_, i) => ({ id: crypto.randomUUID(), title: `Habit ${i + 1}` })),
      today,
    )
    const card = await openHabits()
    await userEvent.click(await card.findByRole('button', { name: 'Edit habits' }))
    expect(card.queryByRole('textbox', { name: 'New habit' })).not.toBeInTheDocument()
    expect(card.getByText('You have 10 habits, the most for now.')).toBeInTheDocument()
  })
})
