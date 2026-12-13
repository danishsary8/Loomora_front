import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { GuestSaveBanner } from './GuestSaveBanner'
import { useSavePlanIntent } from './savePlanIntent'

afterEach(() => useSavePlanIntent.getState().clear())

function renderBanner() {
  render(
    <MemoryRouter initialEntries={['/today']}>
      <Routes>
        <Route path="/today" element={<GuestSaveBanner today="2026-12-13" />} />
        <Route path="/sign-up" element={<p>Sign-up page</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

it('Sign up on the Save your plan banner moves the guest plan to the new account', async () => {
  renderBanner()

  await userEvent.click(screen.getByRole('link', { name: 'Sign up' }))

  expect(await screen.findByText('Sign-up page')).toBeInTheDocument()
  expect(useSavePlanIntent.getState().pending).toBe(true)
})
