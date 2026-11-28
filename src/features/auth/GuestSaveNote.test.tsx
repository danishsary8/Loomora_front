import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { useSession } from '@/lib/api'
import { makeTokenResponse, makeUser } from '@/test/apiMocks'
import { renderRoute } from '@/test/renderRoute'
import { GuestSaveNote } from './GuestSaveNote'
import { useSavePlanIntent } from './savePlanIntent'

async function openAddSheet() {
  const [addButton] = await screen.findAllByRole('button', { name: /add a to-do/i })
  if (!addButton) throw new Error('No add button')
  await userEvent.click(addButton)
  return screen.findByRole('dialog')
}

describe('Guest reminder in the add-to-do sheet (UX-035)', () => {
  afterEach(() => useSavePlanIntent.getState().clear())

  it('tells a guest the plan is only on this phone', async () => {
    renderRoute('/today')
    await openAddSheet()
    expect(screen.getByText(/saved on this phone only/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
  })

  it('"Create a free account" keeps the plan and opens sign up', async () => {
    const { router } = renderRoute('/today')
    await openAddSheet()
    await userEvent.click(screen.getByRole('button', { name: 'Create a free account' }))
    expect(useSavePlanIntent.getState().pending).toBe(true)
    expect(router.state.location.pathname).toBe('/sign-up')
  })

  it('is not shown to a signed-in user', () => {
    act(() => useSession.getState().signIn(makeTokenResponse(makeUser({ survey_done: true }))))
    const { container } = render(
      <MemoryRouter>
        <GuestSaveNote />
      </MemoryRouter>,
    )
    expect(container).toBeEmptyDOMElement()
    act(() => useSession.getState().signOut())
  })
})
