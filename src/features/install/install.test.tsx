import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InstallApp } from './InstallApp'
import {
  isIosDevice,
  listenForInstallPrompt,
  promptInstall,
  useInstallState,
} from './installPrompt'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150.0 Safari/537.36'

function fakePromptEvent(outcome: 'accepted' | 'dismissed') {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: vi.fn(() => Promise.resolve()),
    userChoice: Promise.resolve({ outcome }),
  })
  return event
}

function setUserAgent(value: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(value)
}

beforeEach(() => {
  useInstallState.setState({ deferred: null, installed: false })
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('installPrompt', () => {
  it('detects iPhone, iPad and touch Macs, but not desktop Chrome', () => {
    expect(isIosDevice(IPHONE, 5)).toBe(true)
    expect(isIosDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isIosDevice(CHROME, 0)).toBe(false)
  })

  it('keeps the browser prompt, uses it once, and marks the app installed when accepted', async () => {
    listenForInstallPrompt()
    const event = fakePromptEvent('accepted')
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true)
    expect(useInstallState.getState().deferred).toBe(event)

    await act(() => promptInstall())
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(useInstallState.getState()).toEqual({ deferred: null, installed: true })
  })

  it('marks the app installed after the appinstalled event', () => {
    listenForInstallPrompt()
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(useInstallState.getState().installed).toBe(true)
  })
})

describe('InstallApp', () => {
  it('stays hidden when the browser cannot install and it is not an iPhone', () => {
    setUserAgent(CHROME)
    const { container } = render(<InstallApp variant="button" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('stays hidden once installed', () => {
    setUserAgent(IPHONE)
    useInstallState.setState({ installed: true })
    const { container } = render(<InstallApp variant="button" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('opens the browser prompt in one tap where it is offered', async () => {
    setUserAgent(CHROME)
    const event = fakePromptEvent('dismissed')
    useInstallState.setState({ deferred: event })
    render(<InstallApp variant="button" />)
    await userEvent.click(screen.getByRole('button', { name: 'Install the app' }))
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(useInstallState.getState().installed).toBe(false)
  })

  it('shows the two Share-menu steps on an iPhone', async () => {
    setUserAgent(IPHONE)
    render(
      <ul>
        <InstallApp variant="row" />
      </ul>,
    )
    await userEvent.click(screen.getByRole('button', { name: /Install the app/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add Loomora to your Home Screen' })
    expect(dialog).toHaveTextContent('Step 1: Tap the Share button')
    expect(dialog).toHaveTextContent('Step 2: Choose “Add to Home Screen”')
  })
})
