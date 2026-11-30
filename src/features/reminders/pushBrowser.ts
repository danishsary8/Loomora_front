import { ApiError, pushApi, useSession } from '@/lib/api'
import {
  getPushDevice,
  putPushDevice,
  removePushDevice,
  type PushAccount,
  type PushDevice,
} from './pushState'

type PushStatus = 'unsupported' | 'loading' | 'blocked' | 'off' | 'on'

/** The part of turning notifications on or off that failed, so the message can say which. */
export type PushStep =
  | 'serviceWorker'
  | 'serverKey'
  | 'serverUnavailable'
  | 'subscribe'
  | 'register'
  | 'network'
  | 'disable'

export class PushStepError extends Error {
  constructor(
    readonly step: PushStep,
    cause?: unknown,
  ) {
    super(`Push step failed: ${step}`, { cause })
  }
}

/** Runs one step and labels any failure with it. A 503 means push is not set up on the server. */
async function step<T>(name: PushStep, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (error instanceof PushStepError) throw error
    if (error instanceof ApiError && error.isNetwork) throw new PushStepError('network', error)
    if (error instanceof ApiError && error.status === 503) {
      throw new PushStepError('serverUnavailable', error)
    }
    throw new PushStepError(name, error)
  }
}

async function closeNotifications(
  registration: ServiceWorkerRegistration | undefined,
  accountId: string,
) {
  const notifications = await registration?.getNotifications?.().catch(() => [])
  for (const notification of notifications ?? []) {
    if (notification.data?.type === 'reminder' && notification.data.accountId === accountId) {
      notification.close()
    }
  }
}

async function withDeviceLock<T>(operation: () => Promise<T>): Promise<T> {
  return await (navigator.locks?.request('loomora-push-device', operation) ?? operation())
}

function matchesDevice(
  saved: PushDevice | undefined,
  account: PushAccount,
  subscription: PushSubscription | null,
) {
  return (
    !!saved &&
    saved.endpoint === subscription?.endpoint &&
    saved.accountId === account.accountId &&
    saved.expiresAt === account.expiresAt
  )
}

export async function browserPushStatus(account: PushAccount): Promise<PushStatus> {
  if (
    typeof Notification === 'undefined' ||
    typeof PushManager === 'undefined' ||
    typeof caches === 'undefined' ||
    !navigator.serviceWorker
  ) {
    return 'unsupported'
  }
  if (Notification.permission === 'denied') return 'blocked'
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) return 'loading'
  const subscription = await registration.pushManager.getSubscription()
  const saved = await getPushDevice()
  return Notification.permission === 'granted' && matchesDevice(saved, account, subscription)
    ? 'on'
    : 'off'
}

function decodeVapidKey(key: string) {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (char) =>
    char.charCodeAt(0),
  )
}

/** Call directly from the opt-in tap, before any asynchronous work. */
export async function enableBrowserPush(
  account: PushAccount,
  isCurrentSession: () => boolean,
): Promise<'on' | 'off' | 'blocked'> {
  const permission =
    Notification.permission === 'default'
      ? await Notification.requestPermission()
      : Notification.permission
  if (permission !== 'granted' || !isCurrentSession()) {
    return permission === 'denied' ? 'blocked' : 'off'
  }

  return withDeviceLock(() => registerDevice(account, isCurrentSession))
}

async function registerDevice(
  account: PushAccount,
  isCurrentSession: () => boolean,
): Promise<'on' | 'off'> {
  const registration = await step('serviceWorker', async () => {
    const found = await navigator.serviceWorker.getRegistration()
    if (!found?.active) throw new Error('Service worker is unavailable')
    return found
  })
  const { pushManager } = registration
  const existing = await pushManager.getSubscription()
  const saved = await getPushDevice()
  if (!isCurrentSession()) return 'off'
  if (matchesDevice(saved, account, existing)) return 'on'

  const applicationServerKey = await step('serverKey', async () =>
    decodeVapidKey(await pushApi.publicKey()),
  )
  // An unused subscription may belong to an earlier session on this browser.
  if (!isCurrentSession()) return 'off'
  await existing?.unsubscribe()
  if (!isCurrentSession()) return 'off'

  const subscription = await step('subscribe', () =>
    pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }),
  )
  try {
    const { keys } = subscription.toJSON()
    if (!keys?.p256dh || !keys.auth || !isCurrentSession()) throw new Error('Subscription changed')
    const encodings = PushManager.supportedContentEncodings
    const { p256dh, auth } = keys
    await step('register', () =>
      pushApi.register({
        endpoint: subscription.endpoint,
        keys: { p256dh, auth },
        content_encoding: encodings && !encodings.includes('aes128gcm') ? 'aesgcm' : 'aes128gcm',
      }),
    )
    if (!isCurrentSession()) throw new Error('Session changed')
    await putPushDevice({ ...account, endpoint: subscription.endpoint })
    if (!isCurrentSession()) {
      await removePushDevice()
      throw new Error('Session changed')
    }
    return 'on'
  } catch (error) {
    await subscription.unsubscribe().catch(() => undefined)
    throw error
  }
}

export function disableBrowserPush(isCurrentSession: () => boolean) {
  return step('disable', () =>
    withDeviceLock(async () => {
      const saved = await getPushDevice()
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = await registration?.pushManager.getSubscription()
      if (!isCurrentSession()) return
      await removePushDevice()
      const requests: Promise<unknown>[] = []
      if (saved && isCurrentSession()) {
        requests.push(
          pushApi.remove(saved.endpoint),
          closeNotifications(registration, saved.accountId),
        )
      }
      if (subscription && subscription.endpoint === saved?.endpoint) {
        requests.push(subscription.unsubscribe())
      }
      await Promise.all(requests)
    }),
  )
}

export function listenForPushSignOut() {
  if (typeof caches === 'undefined' || !navigator.serviceWorker) return
  useSession.subscribe((session, previous) => {
    if (!previous.user || previous.token === session.token) return
    const previousId = previous.user.id
    void withDeviceLock(async () => {
      const saved = await getPushDevice()
      const wasEnabled = saved?.accountId === previousId && saved.expiresAt === previous.expiresAt
      if (wasEnabled) await removePushDevice()
      const registration = await navigator.serviceWorker.getRegistration()
      await closeNotifications(registration, previousId)
      if (!wasEnabled) return
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription?.endpoint === saved.endpoint) await subscription.unsubscribe()
    }).catch(() => {
      // Auth and sign-out remain available when browser storage is unavailable.
    })
  })
}
