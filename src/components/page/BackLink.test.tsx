import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { BackLink } from './BackLink'

function renderAt(entries: string[]) {
  const router = createMemoryRouter(
    [
      { path: '/notes', element: <BackLink fallback="/insights" label="Insights" /> },
      { path: '/insights', element: <h1>Insights page</h1> },
      { path: '/today', element: <h1>Today page</h1> },
    ],
    { initialEntries: entries, initialIndex: entries.length - 1 },
  )
  render(<RouterProvider router={router} />)
  return router
}

describe('BackLink', () => {
  it('goes back in history when there is a previous screen', async () => {
    const router = renderAt(['/today', '/notes'])
    await userEvent.click(screen.getByRole('button', { name: 'Back to Insights' }))
    expect(router.state.location.pathname).toBe('/today')
  })

  it('goes to the fallback when the screen was opened directly', async () => {
    const router = renderAt(['/notes'])
    await userEvent.click(screen.getByRole('button', { name: 'Back to Insights' }))
    expect(router.state.location.pathname).toBe('/insights')
  })
})
