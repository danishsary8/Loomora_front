import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { useSession } from '@/lib/api'
import { makeTokenResponse, makeUser } from '@/test/apiMocks'
import type { PendingFocusSave } from './focusRuntime'
import { MissingScheduleRecovery } from './MissingScheduleRecovery'

const session = {
  scope: 'account',
  id: 'pending-1',
  attempts: 1,
  missingSchedule: true,
  payload: { started_at: '2026-12-01T15:05:00Z' },
} as unknown as PendingFocusSave

function renderRecovery() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MissingScheduleRecovery sessions={[session]} busy={false} onConfirm={() => {}} />
    </QueryClientProvider>,
  )
}

it.each([
  ['24h', '15:05'],
  ['12h', '3:05 PM'],
] as const)('shows when the session started on the %s clock the user chose', (format, time) => {
  const user = makeUser({ time_format: format, week_starts_on: 1, timezone: 'UTC' })
  useSession.getState().signIn(makeTokenResponse(user))
  renderRecovery()
  expect(screen.getByText(/^Session started/)).toHaveTextContent(new RegExp(`${time}$`))
})
