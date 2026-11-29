import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { AppProviders } from '@/app/AppProviders'
import { createQueryClient } from '@/app/queryClient'
import { createTestRepository } from '@/test/renderRoute'
import { isPendingTodo, pendingTodayTodo } from './optimisticTodo'
import { useCreateTodo, useTodayTodos, useUpdateTodo } from './useTodos'

const DATE = '2026-10-24'

function setup() {
  const { db, repo } = createTestRepository()
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <AppProviders todoRepository={repo} guestDatabase={db} queryClient={createQueryClient()}>
        {children}
      </AppProviders>
    )
  }
  return { repo, wrapper }
}

describe('pendingTodayTodo', () => {
  it('builds a pending row for today, undated or overdue to-dos', () => {
    const row = pendingTodayTodo({ title: 'Read', due_date: '2026-10-20' }, DATE)
    expect(row && isPendingTodo(row.id)).toBe(true)
    expect(row).toMatchObject({ title: 'Read', category: 'other', overdue: true, subtasks: [] })
    expect(pendingTodayTodo({ title: 'Undated' }, DATE)?.overdue).toBe(false)
  })

  it('leaves out a to-do due on a later day', () => {
    expect(pendingTodayTodo({ title: 'Later', due_date: '2026-10-25' }, DATE)).toBeNull()
  })
})

describe('optimistic to-do writes', () => {
  it('shows a new to-do at once, before saving finishes', async () => {
    const { repo, wrapper } = setup()
    vi.spyOn(repo, 'create').mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => ({ create: useCreateTodo(), list: useTodayTodos(DATE) }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.list.data).toEqual([]))

    act(() => result.current.create.mutate({ title: 'Quick add' }))

    await waitFor(() => expect(result.current.list.data).toHaveLength(1))
    const [row] = result.current.list.data ?? []
    expect(row?.title).toBe('Quick add')
    expect(row && isPendingTodo(row.id)).toBe(true)
  })

  it('shows an edit at once and rolls it back when saving fails', async () => {
    const { repo, wrapper } = setup()
    const todo = await repo.create({ title: 'Original' })
    let fail: (error: Error) => void = () => {}
    vi.spyOn(repo, 'update').mockReturnValue(new Promise((_, reject) => (fail = reject)))
    const { result } = renderHook(() => ({ update: useUpdateTodo(), list: useTodayTodos(DATE) }), {
      wrapper,
    })
    await waitFor(() => expect(result.current.list.data?.[0]?.title).toBe('Original'))

    act(() => result.current.update.mutate({ id: todo.id, patch: { title: 'Renamed' } }))
    await waitFor(() => expect(result.current.list.data?.[0]?.title).toBe('Renamed'))

    act(() => fail(new Error('offline')))
    await waitFor(() => expect(result.current.list.data?.[0]?.title).toBe('Original'))
  })
})
