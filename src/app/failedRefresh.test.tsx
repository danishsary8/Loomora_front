import { act, screen, waitFor } from '@testing-library/react'
import { toLocalDate } from '@/lib/date'
import { GuestScheduleRepository } from '@/lib/storage'
import { createTestRepository, renderRoute } from '@/test/renderRoute'

async function openScreen(path: string) {
  const { db, repo: todos } = createTestRepository()
  const schedule = new GuestScheduleRepository({ db })
  const todo = await todos.create({ title: 'Read chapter 4', due_date: toLocalDate() })
  await todos.setDone(todo.id, true)
  await schedule.create({
    title: 'Study',
    start_time: '09:00',
    end_time: '10:00',
    days: [0, 1, 2, 3, 4, 5, 6],
  })
  return { todos, schedule, ...renderRoute(path, todos, schedule, db) }
}

// Every edit reads the list again. If that read fails, what was already loaded stays readable.
describe('a failed refresh keeps the loaded screen', () => {
  it.each([
    { path: '/today', shown: /Read chapter 4/ },
    { path: '/week', shown: /Study/ },
    { path: '/insights', shown: /1 done \/ 1 due/ },
  ])('$path', async ({ path, shown }) => {
    const { queryClient, todos, schedule } = await openScreen(path)
    await screen.findAllByText(shown)
    const reads = [
      vi.spyOn(todos, 'listForDate').mockRejectedValue(new Error('failed')),
      vi.spyOn(todos, 'listAll').mockRejectedValue(new Error('failed')),
      vi.spyOn(schedule, 'listItems').mockRejectedValue(new Error('failed')),
    ]

    await act(async () => {
      await queryClient.invalidateQueries()
    })

    await waitFor(() => expect(reads.some((read) => read.mock.calls.length > 0)).toBe(true))
    expect(screen.getAllByText(shown)[0]).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).toBeNull()
  })
})
