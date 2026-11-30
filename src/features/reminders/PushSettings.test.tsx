import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useInstallState } from '@/features/install/installPrompt'
import { PushSettings } from './PushSettings'
import { getPushDevice, putPushDevice, removePushDevice } from './pushState'
import { API, server } from '@/test/apiMocks'

vi.mock('./pushState', () => ({
  getPushDevice: vi.fn(),
  putPushDevice: vi.fn(),
  removePushDevice: vi.fn(),
}))

const account = { accountId: 'account', expiresAt: '2099-01-01T00:00:00Z' }
const endpoint = 'https://fcm.googleapis.com/fcm/send/test'
const subscription = {
  endpoint,
  toJSON: () => ({ keys: { p256dh: 'public', auth: 'secret' } }),
  unsubscribe: vi.fn(async () => true),
}
const permission = vi.fn<() => Promise<NotificationPermission>>()
const getSubscription = vi.fn<() => Promise<typeof subscription | null>>()
const subscribe = vi.fn(async () => subscription)

function settings(current = account) {
  return render(
    <ul>
      <PushSettings account={current} onCreateAccount={vi.fn()} />
    </ul>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getPushDevice).mockResolvedValue(undefined)
  getSubscription.mockResolvedValue(null)
  permission.mockResolvedValue('granted')
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: permission })
  vi.stubGlobal('PushManager', { supportedContentEncodings: ['aes128gcm'] })
  vi.stubGlobal('caches', {})
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: async () => ({
        active: {},
        pushManager: { getSubscription, subscribe },
        getNotifications: async () => [],
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    },
  })
  useInstallState.setState({ installed: false })
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker')
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('requests permission on a tap and posts the browser subscription', async () => {
  const saved = vi.fn()
  server.use(
    http.get(`${API}/push/public-key`, () => HttpResponse.json({ data: { key: 'AQID' } })),
    http.post(`${API}/push/subscriptions`, async ({ request }) => {
      saved(await request.json())
      return new HttpResponse(null, { status: 204 })
    }),
  )
  settings()
  const control = await screen.findByRole('switch', { name: 'Notifications' })
  expect(control).toHaveAttribute('aria-checked', 'false')
  expect(permission).not.toHaveBeenCalled()
  expect(subscribe).not.toHaveBeenCalled()
  fireEvent.click(control)
  await waitFor(() => expect(control).toHaveAttribute('aria-checked', 'true'))
  expect(permission).toHaveBeenCalledOnce()
  expect(subscribe).toHaveBeenCalledWith({
    userVisibleOnly: true,
    applicationServerKey: expect.any(Uint8Array),
  })
  expect(saved).toHaveBeenCalledWith({
    endpoint,
    keys: { p256dh: 'public', auth: 'secret' },
    content_encoding: 'aes128gcm',
  })
  expect(putPushDevice).toHaveBeenCalledWith({ ...account, endpoint })
})

it('removes the server subscription and unsubscribes this browser', async () => {
  vi.stubGlobal('Notification', { permission: 'granted' })
  getSubscription.mockResolvedValue(subscription)
  vi.mocked(getPushDevice).mockResolvedValue({ ...account, endpoint })
  const removed = vi.fn()
  server.use(
    http.delete(`${API}/push/subscriptions`, async ({ request }) => {
      removed(await request.json())
      return new HttpResponse(null, { status: 204 })
    }),
  )
  settings()
  const control = await screen.findByRole('switch', { checked: true })
  fireEvent.click(control)
  await waitFor(() => expect(control).toHaveAttribute('aria-checked', 'false'))
  expect(removed).toHaveBeenCalledWith({ endpoint })
  expect(subscription.unsubscribe).toHaveBeenCalledOnce()
  expect(removePushDevice).toHaveBeenCalledOnce()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('shows blocked and unsupported states without asking permission', async () => {
  vi.stubGlobal('Notification', { permission: 'denied', requestPermission: permission })
  const view = settings()
  expect(await screen.findByText(/blocked in your browser/i)).toBeVisible()
  view.unmount()
  vi.stubGlobal('PushManager', undefined)
  settings()
  expect(await screen.findByText(/does not support push/i)).toBeVisible()
  expect(permission).not.toHaveBeenCalled()
})

it('opens the existing install guide for an iPhone browser', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone')
  settings()
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications' }))
  expect(await screen.findByRole('dialog')).toBeVisible()
  expect(permission).not.toHaveBeenCalled()
})

it.each([
  [
    'the server has no push keys',
    () =>
      server.use(
        http.get(`${API}/push/public-key`, () =>
          HttpResponse.json({ message: 'Unavailable' }, { status: 503 }),
        ),
      ),
    /aren’t set up on the server yet/,
  ],
  [
    'the device refuses a subscription',
    () => {
      server.use(
        http.get(`${API}/push/public-key`, () => HttpResponse.json({ data: { key: 'AQID' } })),
      )
      subscribe.mockRejectedValueOnce(new Error('NotAllowedError'))
    },
    /device refused to create a notification subscription/,
  ],
])('says which step failed when %s', async (_case, arrange, message) => {
  arrange()
  settings()
  fireEvent.click(await screen.findByRole('switch', { name: 'Notifications' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(putPushDevice).not.toHaveBeenCalled()
})
