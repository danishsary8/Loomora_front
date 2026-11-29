import { render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { AppProviders } from '@/app/AppProviders'
import { useSession } from '@/lib/api'
import { API, http, HttpResponse, makeTokenResponse, server } from '@/test/apiMocks'
import { PushReminderAction } from './PushReminderAction'
import { takePushAction } from './pushState'

vi.mock('./pushState', () => ({ takePushAction: vi.fn() }))

const todoId = 'c276cc59-4e9d-489a-9cdc-ef64d30dd82c'
const nonce = 'ddbcc096-110d-40f6-85db-1a4472aefec4'
const path = `/today?reminder=${todoId}&action=snooze&pushAction=${nonce}`

function renderAction() {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <PushReminderAction today="2026-11-29" />
      </MemoryRouter>
    </AppProviders>,
  )
}

it('snoozes an authorized notification with the signed-in session', async () => {
  const session = makeTokenResponse()
  useSession.getState().signIn(session)
  vi.mocked(takePushAction).mockReset().mockResolvedValue(true)
  const sent = vi.fn()
  server.use(
    http.post(`${API}/todos/${todoId}/reminder/snooze`, async ({ request }) => {
      sent(request.headers.get('Authorization'), await request.json())
      return HttpResponse.json({ data: { id: todoId } })
    }),
  )

  renderAction()

  await waitFor(() =>
    expect(sent).toHaveBeenCalledExactlyOnceWith(`Bearer ${session.token}`, {
      minutes: 10,
    }),
  )
  expect(takePushAction).toHaveBeenCalledWith(nonce, session.user.id, todoId, 'snooze')
})

it('ignores a reminder action URL without a matching worker record', async () => {
  const session = makeTokenResponse()
  useSession.getState().signIn(session)
  vi.mocked(takePushAction).mockReset().mockResolvedValue(false)
  const sent = vi.fn()
  server.use(
    http.post(`${API}/todos/${todoId}/reminder/snooze`, () => {
      sent()
      return HttpResponse.json({ data: { id: todoId } })
    }),
  )

  renderAction()

  await waitFor(() =>
    expect(takePushAction).toHaveBeenCalledWith(nonce, session.user.id, todoId, 'snooze'),
  )
  expect(sent).not.toHaveBeenCalled()
})
