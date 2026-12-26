import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import { createQueryClient } from '@/app/queryClient'
import { useSession } from '@/lib/api'
import { API, http, HttpResponse, makeTokenResponse, server } from '@/test/apiMocks'
import { createTestRepository } from '@/test/renderRoute'
import { AskLoomora } from './AskLoomora'
import { AssistantPanel } from './AssistantPanel'
import type { AssistantAction, ChatMessage } from './types'
import { MAX_TURNS, recentTurns } from './useAssistantChat'

const PARENT_ID = '2b8f4a52-6a8e-4c43-9d2f-1f0a9c3e7b11'

function apiTodo(body: Record<string, unknown>) {
  return {
    id: crypto.randomUUID(),
    category: 'other',
    priority: 'normal',
    notes: null,
    parent_id: null,
    repeat_rule: null,
    next_todo_id: null,
    remind_at: null,
    subtasks: [],
    due_date: null,
    done_at: null,
    overdue: false,
    old: false,
    created_at: '2026-10-24T03:00:00Z',
    ...body,
  }
}

function renderSheet(handlers = { onOpenFeedback: vi.fn(), onCreateAccount: vi.fn() }) {
  const { db, repo } = createTestRepository()
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <AppProviders todoRepository={repo} guestDatabase={db} queryClient={createQueryClient()}>
        <MemoryRouter>{children}</MemoryRouter>
      </AppProviders>
    )
  }
  render(
    <AssistantPanel open mode="planner" onModeChange={vi.fn()} onClose={vi.fn()} {...handlers} />,
    { wrapper: Wrapper },
  )
  return { user: userEvent.setup(), ...handlers }
}

/** Answers every assistant message with this reply and records what was sent. */
function replyWith(reply: string, actions: AssistantAction[] = []) {
  const sent: unknown[] = []
  server.use(
    http.post(`${API}/assistant/messages`, async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({ data: { reply, actions } })
    }),
  )
  return sent
}

function signIn() {
  useSession.getState().signIn(makeTokenResponse())
}

describe('recentTurns', () => {
  it('sends at most 20 turns and always starts with the user', () => {
    const history: ChatMessage[] = Array.from({ length: 25 }, (_, id) => ({
      id,
      role: id % 2 === 0 ? 'user' : 'assistant',
      content: `turn ${id}`,
      actions: [],
    }))

    const turns = recentTurns(history)

    expect(turns.length).toBeLessThanOrEqual(MAX_TURNS)
    expect(turns[0]).toEqual({ role: 'user', content: 'turn 6' })
    expect(turns.at(-1)).toEqual({ role: 'user', content: 'turn 24' })
  })
})

describe('AI planner', () => {
  it('asks guests to create a free account', async () => {
    const { user, onCreateAccount } = renderSheet()

    expect(screen.getByText(/needs a free account/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Message')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Create a free account' }))
    expect(onCreateAccount).toHaveBeenCalledOnce()
  })

  it('sends a starter question and shows the reply', async () => {
    signIn()
    const sent = replyWith('Two to-dos are left: Read and Gym.')
    const { user } = renderSheet()

    await user.click(screen.getByRole('button', { name: "What's left today?" }))

    expect(await screen.findByText('Two to-dos are left: Read and Gym.')).toBeInTheDocument()
    expect(sent).toEqual([{ messages: [{ role: 'user', content: "What's left today?" }] }])
  })

  it('sends the earlier turns with a typed follow-up', async () => {
    signIn()
    const sent = replyWith('Sure.')
    const { user } = renderSheet()

    await user.type(screen.getByLabelText('Message'), 'Hi{Enter}')
    await screen.findByText('Sure.')
    await user.type(screen.getByLabelText('Message'), 'Plan my evening')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findAllByText('Sure.')

    expect(sent.at(-1)).toEqual({
      messages: [
        { role: 'user', content: 'Hi' },
        { role: 'assistant', content: 'Sure.' },
        { role: 'user', content: 'Plan my evening' },
      ],
    })
  })

  it('adds a suggested to-do only when the user taps Add', async () => {
    signIn()
    const created: unknown[] = []
    server.use(
      http.post(`${API}/todos`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        created.push(body)
        return HttpResponse.json({ data: apiTodo(body) }, { status: 201 })
      }),
    )
    replyWith('Tap Add to save it.', [
      { type: 'create_todo', todo: { title: 'Gym', due_date: '2026-10-25', category: 'health' } },
    ])
    const { user } = renderSheet()

    await user.type(screen.getByLabelText('Message'), 'Add gym tomorrow{Enter}')
    const [card] = await screen.findAllByRole('article')
    if (!card) throw new Error('No suggestion card')
    expect(within(card).getByText('Health')).toBeInTheDocument()
    expect(created).toEqual([])

    await user.click(within(card).getByRole('button', { name: 'Add' }))

    expect(await within(card).findByRole('status')).toHaveTextContent('Added')
    expect(created).toEqual([{ title: 'Gym', due_date: '2026-10-25', category: 'health' }])
  })

  it('adds subtasks under their to-do and a schedule block', async () => {
    signIn()
    const todos: unknown[] = []
    const items: unknown[] = []
    server.use(
      http.post(`${API}/todos`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        todos.push(body)
        return HttpResponse.json({ data: apiTodo(body) }, { status: 201 })
      }),
      http.post(`${API}/schedule/items`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        items.push(body)
        return HttpResponse.json(
          { data: { id: crypto.randomUUID(), created_at: '2026-10-24T03:00:00Z', ...body } },
          { status: 201 },
        )
      }),
      http.get(`${API}/schedule/items`, () => HttpResponse.json({ data: [] })),
      http.get(`${API}/schedule/day`, () => HttpResponse.json({ data: [] })),
      http.get(`${API}/streak`, () =>
        HttpResponse.json({ data: { current_streak: 0, longest_streak: 0, today_counted: false } }),
      ),
    )
    replyWith('Here you go.', [
      { type: 'add_subtasks', parent_id: PARENT_ID, titles: ['Outline', 'Draft'] },
      {
        type: 'create_schedule_item',
        item: { title: 'Run', start_time: '18:00', end_time: '19:00', days: [0, 2] },
      },
    ])
    const { user } = renderSheet()

    await user.type(screen.getByLabelText('Message'), 'Help{Enter}')
    const [subtasks, block] = await screen.findAllByRole('article')
    if (!subtasks || !block) throw new Error('Expected two suggestion cards')
    expect(within(subtasks).getByText('2 subtasks')).toBeInTheDocument()
    expect(within(block).getByText('18:00 to 19:00')).toBeInTheDocument()
    expect(within(block).getByText('Mon, Wed')).toBeInTheDocument()

    await user.click(within(subtasks).getByRole('button', { name: 'Add' }))
    await user.click(within(block).getByRole('button', { name: 'Add' }))

    await within(block).findByRole('status')
    expect(todos).toEqual([
      { title: 'Outline', parent_id: PARENT_ID },
      { title: 'Draft', parent_id: PARENT_ID },
    ])
    expect(items).toEqual([{ title: 'Run', start_time: '18:00', end_time: '19:00', days: [0, 2] }])
  })

  it('hides a dismissed suggestion and opens feedback when offered', async () => {
    signIn()
    replyWith('I am not sure. You can tell the team.', [
      { type: 'create_todo', todo: { title: 'Maybe later' } },
      { type: 'open_feedback' },
    ])
    const { user, onOpenFeedback } = renderSheet()

    await user.type(screen.getByLabelText('Message'), 'Export my data{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Dismiss' }))
    expect(screen.queryByText('Maybe later')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Send feedback' }))
    expect(onOpenFeedback).toHaveBeenCalledOnce()
  })

  it.each([
    [429, "You've reached the message limit. Try again later."],
    [503, 'The AI planner is not available right now. Try again later. The app guide still works.'],
  ])('shows a %i and gives the message back', async (status, text) => {
    signIn()
    server.use(
      http.post(`${API}/assistant/messages`, () =>
        HttpResponse.json({ message: 'No' }, { status }),
      ),
    )
    const { user } = renderSheet()

    await user.type(screen.getByLabelText('Message'), 'Hello{Enter}')

    expect(await screen.findByRole('alert')).toHaveTextContent(text)
    expect(screen.getByLabelText('Message')).toHaveValue('Hello')
    const conversation = screen.getByRole('list', { name: 'Conversation' })
    expect(within(conversation).queryByText('Hello')).not.toBeInTheDocument()
  })
})

describe('Ask Loomora panel', () => {
  function renderLauncher() {
    const { db, repo } = createTestRepository()
    render(
      <AppProviders todoRepository={repo} guestDatabase={db} queryClient={createQueryClient()}>
        <MemoryRouter>
          <AskLoomora variant="button" />
        </MemoryRouter>
      </AppProviders>,
    )
    return userEvent.setup()
  }

  it('opens on the offline app guide, answers from the built-in topics, and works for guests', async () => {
    const user = renderLauncher()
    await user.click(screen.getByRole('button', { name: /Open Ask Loomora/ }))

    expect(await screen.findByRole('tab', { name: /App guide/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByText(/works offline and without an account/)).toBeInTheDocument()

    await user.type(screen.getByLabelText('Ask about the app'), 'How do I set a reminder?{Enter}')
    const conversation = screen.getByRole('list', { name: 'Conversation' })
    expect(within(conversation).getByText('Reminders and picking a time')).toBeInTheDocument()
    expect(
      within(conversation).getByText(/tap the time field to open the clock/),
    ).toBeInTheDocument()

    await user.type(screen.getByLabelText('Ask about the app'), 'zzzz{Enter}')
    expect(within(conversation).getByText(/couldn't find that in the guide/)).toBeInTheDocument()
  })

  it('opens a popular topic with its screen link', async () => {
    const user = renderLauncher()
    await user.click(screen.getByRole('button', { name: /Open Ask Loomora/ }))

    await user.click(await screen.findByRole('button', { name: 'Priority and the colored edge' }))
    const conversation = screen.getByRole('list', { name: 'Conversation' })
    expect(within(conversation).getByText(/ember orange for High/)).toBeInTheDocument()
  })

  it('switches to the AI planner with the arrow keys and asks guests for an account', async () => {
    const user = renderLauncher()
    await user.click(screen.getByRole('button', { name: /Open Ask Loomora/ }))

    ;(await screen.findByRole('tab', { name: /App guide/ })).focus()
    await user.keyboard('{ArrowRight}')

    const planner = screen.getByRole('tab', { name: /AI planner/ })
    expect(planner).toHaveAttribute('aria-selected', 'true')
    expect(planner).toHaveFocus()
    expect(screen.getByText(/Needs an internet connection and a free account/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create a free account' })).toBeInTheDocument()
  })
})
