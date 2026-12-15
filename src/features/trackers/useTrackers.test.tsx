import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { toLocalDate } from '@/lib/date'
import { GuestDatabase } from '@/lib/storage/db'
import { GuestTrackerRepository } from '@/lib/storage/GuestTrackerRepository'
import { TrackerRepositoryContext } from '@/lib/storage/trackerContext'
import { useSaveDayLog, useSetHabitDone, useTrackerStats } from './useTrackers'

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
