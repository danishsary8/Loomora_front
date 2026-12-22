import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { toLocalDate } from '@/lib/date'
import { GuestDatabase } from '@/lib/storage/db'
import { GuestTrackerRepository } from '@/lib/storage/GuestTrackerRepository'
import { TrackerRepositoryContext } from '@/lib/storage/trackerContext'
import {
  useHabits,
  useSaveDayLog,
  useSaveHabits,
  useSetHabitDone,
  useTrackerStats,
} from './useTrackers'

const today = toLocalDate()

function setup() {
  const repo = new GuestTrackerRepository(new GuestDatabase(`test-${crypto.randomUUID()}`))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <TrackerRepositoryContext.Provider value={repo}>{children}</TrackerRepositoryContext.Provider>
    </QueryClientProvider>
  )
  return { repo, wrapper }
}

// A stats read that started before a save finished must not keep showing the old day.
describe('tracker saves refresh the Insights numbers', () => {
  it('after a day-log save', async () => {
    const { wrapper } = setup()
    const { result } = renderHook(
      () => ({ stats: useTrackerStats(today, today), save: useSaveDayLog(today) }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.stats.data).toBeDefined())

    await act(() => result.current.save.mutateAsync(() => ({ water_glasses: 5 })))

    await waitFor(() => expect(result.current.stats.data?.days[0]?.water_glasses).toBe(5))
  })

  it('after a habit tick', async () => {
    const { repo, wrapper } = setup()
    const id = crypto.randomUUID()
    await repo.saveHabits([{ id, title: 'Walk' }], today)
    const { result } = renderHook(
      () => ({ stats: useTrackerStats(today, today), tick: useSetHabitDone(today) }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.stats.data).toBeDefined())

    await act(() => result.current.tick.mutateAsync({ id, done: true }))

    await waitFor(() => expect(result.current.stats.data?.days[0]?.habits_done).toBe(1))
  })
})

describe('habit ticks', () => {
  async function renderHabits(titles: string[]) {
    const { repo, wrapper } = setup()
    const habits = titles.map((title) => ({ id: crypto.randomUUID(), title }))
    await repo.saveHabits(habits, today)
    const { result } = renderHook(
      () => ({ list: useHabits(today), tick: useSetHabitDone(today) }),
      {
        wrapper,
      },
    )
    await waitFor(() => expect(result.current.list.data).toHaveLength(titles.length))
    return { repo, wrapper, ids: habits.map(({ id }) => id), result }
  }

  it('saves a quick tick then untick in that order, even when the first save is slow', async () => {
    const { repo, ids, result } = await renderHabits(['Walk'])
    const [id = ''] = ids
    const save = repo.setHabitDone.bind(repo)
    let release = () => {}
    const slow = new Promise<void>((resolve) => (release = resolve))
    vi.spyOn(repo, 'setHabitDone').mockImplementation(async (habit, date, done) => {
      if (done) await slow
      await save(habit, date, done)
    })

    let ticks: Promise<unknown>[] = []
    act(() => {
      ticks = [true, false].map((done) => result.current.tick.mutateAsync({ id, done }))
    })
    await waitFor(() => expect(result.current.list.data?.[0]?.done).toBe(false))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
      release()
      await Promise.all(ticks)
    })

    expect((await repo.listHabits(today))[0]?.done).toBe(false)
    expect(result.current.list.data?.[0]?.done).toBe(false)
  })

  it('takes back only the tick that failed', async () => {
    const { repo, ids, result } = await renderHabits(['Walk', 'Read'])
    const save = repo.setHabitDone.bind(repo)
    vi.spyOn(repo, 'setHabitDone').mockImplementation(async (habit, date, done) => {
      if (habit === ids[0]) throw new Error('offline')
      await save(habit, date, done)
    })

    await act(async () => {
      await Promise.allSettled(ids.map((id) => result.current.tick.mutateAsync({ id, done: true })))
    })

    await waitFor(() =>
      expect(result.current.list.data?.map(({ done }) => done)).toEqual([false, true]),
    )
  })
  it('keeps a waiting tick on screen after the one before it failed', async () => {
    const { repo, ids, result } = await renderHabits(['Walk', 'Read'])
    const save = repo.setHabitDone.bind(repo)
    vi.spyOn(repo, 'setHabitDone').mockImplementation(async (habit, date, done) => {
      if (habit === ids[0]) throw new Error('offline')
      // Slow enough for the list to be read again before this tick is saved.
      await new Promise((resolve) => setTimeout(resolve, 50))
      await save(habit, date, done)
    })

    await act(async () => {
      await Promise.allSettled(ids.map((id) => result.current.tick.mutateAsync({ id, done: true })))
    })

    expect((await repo.listHabits(today)).map(({ done }) => done)).toEqual([false, true])
    expect(result.current.list.data?.map(({ done }) => done)).toEqual([false, true])
  })

  it('keeps a tick made while the edited list is still saving', async () => {
    const { repo, ids, wrapper } = await renderHabits(['Walk'])
    const [id = ''] = ids
    const { result } = renderHook(
      () => ({ list: useHabits(today), save: useSaveHabits(today), tick: useSetHabitDone(today) }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.list.data).toHaveLength(1))

    await act(async () => {
      const saved = result.current.save.mutateAsync((items) => [
        ...items,
        { id: crypto.randomUUID(), title: 'Read' },
      ])
      await Promise.all([saved, result.current.tick.mutateAsync({ id, done: true })])
    })

    expect((await repo.listHabits(today)).map(({ done }) => done)).toEqual([true, false])
    await waitFor(() =>
      expect(result.current.list.data?.map(({ done }) => done)).toEqual([true, false]),
    )
  })
})
