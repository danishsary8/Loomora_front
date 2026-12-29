import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderRoute } from '@/test/renderRoute'

// Every screen from docs/05 with the h1 it must show.
const SCREENS: [path: string, heading: string][] = [
  ['/', 'Loomora'],
  ['/today', 'Today'],
  ['/week', 'Week'],
  ['/focus', 'Focus'],
  ['/insights', 'Insights'],
  ['/profile', 'Profile'],
  ['/sign-in', 'Sign in'],
  ['/sign-up', 'Create an account'],
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms'],
  ['/styleguide', 'Style guide'],
  ['/does-not-exist', 'Page not found'],
]

describe('routes', () => {
  it.each(SCREENS)('%s renders "%s"', async (path, heading) => {
    renderRoute(path)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument()
  })

  // WCAG 2.2 SC 2.4.2: tabs, history and screen readers name the page, not just the app.
  it.each([
    ['/', 'Loomora'],
    ['/today', 'Today · Loomora'],
    ['/week', 'Week · Loomora'],
    ['/notes', 'Notes · Loomora'],
    ['/sign-in', 'Sign in · Loomora'],
    ['/forgot-password', 'Forgot password · Loomora'],
    ['/privacy', 'Privacy · Loomora'],
    ['/does-not-exist', 'Page not found · Loomora'],
  ])('%s sets the tab title to "%s"', async (path, title) => {
    renderRoute(path)
    await waitFor(() => expect(document.title).toBe(title))
  })

  it('renames the tab when the page changes', async () => {
    const { router } = renderRoute('/today')
    await waitFor(() => expect(document.title).toBe('Today · Loomora'))
    await act(() => router.navigate('/focus'))
    await waitFor(() => expect(document.title).toBe('Focus · Loomora'))
  })

  it('opens the Focus timer from its route', async () => {
    renderRoute('/focus')
    expect(await screen.findByRole('button', { name: 'Start' })).toBeVisible()
  })

  it('/insights shows the Insights dashboard', async () => {
    renderRoute('/insights')
    expect(await screen.findByRole('heading', { level: 1, name: 'Insights' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Date range' })).toBeInTheDocument()
  })

  it('landing goes to Today with "Try it now" (guest, no signup)', async () => {
    const { router } = renderRoute('/')
    await userEvent.click(await screen.findByRole('link', { name: 'Try it now' }))
    expect(router.state.location.pathname).toBe('/today')
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument()
  })

  it('landing links to sign in', async () => {
    renderRoute('/')
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
  })

  it('404 offers a way back to Today', async () => {
    renderRoute('/nope')
    expect(await screen.findByRole('link', { name: 'Go to Today' })).toHaveAttribute(
      'href',
      '/today',
    )
  })
})

describe('app shell', () => {
  it('shows the 5 nav items in order, in both the bottom nav and the sidebar', async () => {
    renderRoute('/today')
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    for (const testId of ['bottom-nav', 'sidebar']) {
      const links = within(screen.getByTestId(testId)).getAllByRole('link')
      expect(links.map((l) => l.textContent)).toEqual([
        'Today',
        'Week',
        'Focus',
        'Insights',
        'Notes',
      ])
    }
  })

  it('marks the current screen with aria-current', async () => {
    renderRoute('/week')
    await screen.findByRole('heading', { level: 1, name: 'Week' })
    const nav = within(screen.getByTestId('bottom-nav'))
    expect(nav.getByRole('link', { name: 'Week' })).toHaveAttribute('aria-current', 'page')
    expect(nav.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current')
  })

  it('navigates between screens from the bottom nav', async () => {
    const { router } = renderRoute('/today')
    await screen.findByRole('heading', { level: 1, name: 'Today' })
    await userEvent.click(
      within(screen.getByTestId('bottom-nav')).getByRole('link', { name: 'Focus' }),
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Focus' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/focus')
  })

  it('opens Profile from the avatar', async () => {
    renderRoute('/today')
    await userEvent.click(await screen.findByRole('link', { name: 'Profile' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Profile' })).toBeInTheDocument()
  })

  it('has a skip link to the main content', async () => {
    renderRoute('/today')
    expect(await screen.findByRole('link', { name: 'Skip to content' })).toHaveAttribute(
      'href',
      '#main',
    )
  })

  it('does not show the app nav on standalone pages', async () => {
    renderRoute('/sign-in')
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })
    expect(screen.queryByTestId('bottom-nav')).not.toBeInTheDocument()
  })
})
