import { act, waitFor } from '@testing-library/react'
import { useSession } from '@/lib/api'
import { API, http, HttpResponse, makeTokenResponse, makeUser, server } from '@/test/apiMocks'
import { renderRoute } from '@/test/renderRoute'
import { resetWarmUpForTests } from './warmUp'

function countHealthChecks() {
  let count = 0
  server.use(
    http.get(`${API}/health`, () => {
      count += 1
      return HttpResponse.json({ status: 'ok' })
    }),
  )
  return () => count
}

describe('Waking the API early (PERF-001)', () => {
  beforeEach(() => resetWarmUpForTests())

  it('pings the API once when the sign-in screen opens', async () => {
    const checks = countHealthChecks()
    renderRoute('/sign-in')
    await waitFor(() => expect(checks()).toBe(1))
  })

  it('does not ping the API for a guest on their local plan', async () => {
    const checks = countHealthChecks()
    renderRoute('/privacy')
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(checks()).toBe(0)
  })

  it('pings only once per page load', async () => {
    const checks = countHealthChecks()
    const { router } = renderRoute('/sign-in')
    await waitFor(() => expect(checks()).toBe(1))
    await act(() => router.navigate('/sign-up'))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(checks()).toBe(1)
  })

  it('pings for a signed-in user', async () => {
    act(() => useSession.getState().signIn(makeTokenResponse(makeUser({ survey_done: true }))))
    const checks = countHealthChecks()
    renderRoute('/privacy')
    await waitFor(() => expect(checks()).toBe(1))
    act(() => useSession.getState().signOut())
  })
})
