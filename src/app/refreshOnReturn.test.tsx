import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useSession } from '@/lib/api'
import { API, http, HttpResponse, makeTokenResponse, server } from '@/test/apiMocks'
import { renderRoute } from '@/test/renderRoute'

const MINUTE = 60_000

const note = (title: string) => ({
  id: crypto.randomUUID(),
  schedule_item_id: null,
  local_date: null,
  title,
  body: 'Body',
  tags: [],
  pinned: false,
  revision: 1,
  created_at: '2026-10-24T03:00:00Z',
  updated_at: '2026-10-24T03:00:00Z',
})

function notesResponse(title: string): Response {
  return HttpResponse.json({
    data: [note(title)],
    links: { prev: null, next: null },
    meta: { current_page: 1, per_page: 50 },
  })
}

function setVisibility(state: 'hidden' | 'visible') {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

function leaveFor(ms: number) {
  setVisibility('hidden')
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + ms)
  setVisibility('visible')
  vi.mocked(Date.now).mockRestore()
}

/** Notes for an account; `answer` is what the server says from now on. */
async function openNotes() {
  let reads = 0
  let answer = () => notesResponse('From this phone')
  server.use(
    http.get(`${API}/notes`, () => {
      reads += 1
      return answer()
    }),
    http.get(`${API}/schedule/items`, () => HttpResponse.json({ data: [] })),
  )
  useSession.getState().signIn(makeTokenResponse())
  renderRoute('/notes')
  await screen.findByText('From this phone')
  return {
    reads: () => reads,
    answerWith: (next: typeof answer) => (answer = next),
  }
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)))

// US-5.2: an account shows the same data on every device, without a manual reload.
describe('coming back to the app', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads what changed on another device after five minutes away', async () => {
    const { answerWith } = await openNotes()
    answerWith(() => notesResponse('From the laptop'))

    leaveFor(5 * MINUTE)

    expect(await screen.findByText('From the laptop')).toBeInTheDocument()
  })

  it('does not reload after a quick switch to another app', async () => {
    const { reads } = await openNotes()

    leaveFor(MINUTE)
    await settle()

    expect(reads()).toBe(1)
  })

  it('does not reload under a note that is being written', async () => {
    const { reads } = await openNotes()
    await userEvent.click(screen.getByRole('button', { name: 'New note' }))
    await screen.findByRole('dialog')

    leaveFor(5 * MINUTE)
    await settle()

    expect(reads()).toBe(1)
  })

  it('keeps the loaded notes on screen when the reload fails', async () => {
    const { reads, answerWith } = await openNotes()
    answerWith(() => new HttpResponse(null, { status: 500 }))

    leaveFor(5 * MINUTE)

    await waitFor(() => expect(reads()).toBe(3), { timeout: 5000 })
    await settle()
    expect(screen.getByText('From this phone')).toBeInTheDocument()
  })

  it('leaves guest data alone', async () => {
    const { queryClient } = renderRoute('/notes')
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    leaveFor(5 * MINUTE)

    expect(invalidate).not.toHaveBeenCalled()
  })
})
