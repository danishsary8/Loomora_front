/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { getPushDevice, recordPushAction } from './features/reminders/pushState'
import en from './i18n/en.json'

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<string | { url: string; revision: string | null }>
}

clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), {
    denylist: [
      /^\/api(?:\/|\?|$)/,
      /^\/auth\/google\/deletion\/callback\/*(?:\?|$)/i,
      /^\/assets(?:\/|\?|$)/,
      /^\/(?:sw\.js|manifest\.webmanifest|workbox-[^/]+\.js)(?:\?|$)/,
    ],
  }),
)

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting())
})

interface ReminderPush {
  type: 'reminder'
  todo_id: string
  title: string
  body: string
  url: '/today'
}

function isReminder(value: unknown): value is ReminderPush {
  if (typeof value !== 'object' || !value) return false
  const payload = value as Record<string, unknown>
  return (
    payload.type === 'reminder' &&
    typeof payload.todo_id === 'string' &&
    typeof payload.title === 'string' &&
    typeof payload.body === 'string' &&
    payload.url === '/today'
  )
}

async function showReminder(event: PushEvent) {
  const message: unknown = event.data?.json()
  if (!isReminder(message)) return
  const device = await getPushDevice()
  if (
    !device ||
    (await self.registration.pushManager.getSubscription())?.endpoint !== device.endpoint
  ) {
    return
  }
  const options: NotificationOptions & { actions: { action: string; title: string }[] } = {
    body: message.body || en.pushNotifications.notificationBody,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: message.todo_id,
    data: {
      type: 'reminder',
      url: message.url,
      todoId: message.todo_id,
      accountId: device.accountId,
      expiresAt: device.expiresAt,
    },
    actions: [
      { action: 'done', title: en.pushNotifications.notificationDone },
      { action: 'snooze', title: en.pushNotifications.notificationSnooze },
    ],
  }
  await self.registration.showNotification(message.title, options)
}

self.addEventListener('push', (event) => {
  event.waitUntil(showReminder(event).catch(() => undefined))
})

async function openReminder(event: NotificationEvent) {
  const url = new URL('/today', self.location.origin)
  const data = event.notification.data as {
    todoId?: string
    accountId?: string
    expiresAt?: string
  } | null
  if (data?.todoId && data.accountId && (event.action === 'done' || event.action === 'snooze')) {
    const device = await getPushDevice().catch(() => undefined)
    if (device?.accountId === data.accountId && device.expiresAt === data.expiresAt) {
      const nonce = await recordPushAction(data.accountId, data.todoId, event.action).catch(
        () => undefined,
      )
      if (nonce) {
        url.searchParams.set('reminder', data.todoId)
        url.searchParams.set('action', event.action)
        url.searchParams.set('pushAction', nonce)
      }
    }
  }

  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const samePage = windows.find((client) => client.url === url.href)
  if (samePage) {
    await samePage.focus()
    return
  }
  // Opening Today separately preserves unsaved work in other Loomora tabs.
  await self.clients.openWindow(url.href)
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openReminder(event))
})
