/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import {
  isFocusEndPush,
  isReminderPush,
  notificationPath,
  type FocusEndPush,
  type ReminderPush,
} from './features/reminders/pushPayload'
import { getPushDevice, recordPushAction, type PushDevice } from './features/reminders/pushState'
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

/** The signed-in device this subscription belongs to, or undefined after a sign-out. */
async function currentDevice() {
  const device = await getPushDevice()
  const endpoint = (await self.registration.pushManager.getSubscription())?.endpoint
  return device && endpoint === device.endpoint ? device : undefined
}

async function showPush(event: PushEvent) {
  const message: unknown = event.data?.json()
  if (!isReminderPush(message) && !isFocusEndPush(message)) return
  const device = await currentDevice()
  if (!device) return
  if (message.type === 'focus_end') await showFocusEnd(message)
  else await showReminder(message, device)
}

async function showFocusEnd(message: FocusEndPush) {
  // A focused Loomora window already rang the Focus alarm.
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  if (windows.some((client) => client.focused)) return
  await self.registration.showNotification(message.title, {
    body: message.body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'focus-end',
    data: { type: 'focus_end', url: message.url },
  })
}

async function showReminder(message: ReminderPush, device: PushDevice) {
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
  event.waitUntil(showPush(event).catch(() => undefined))
})

async function openNotification(event: NotificationEvent) {
  const url = new URL(notificationPath(event.notification.data), self.location.origin)
  if (url.pathname === '/today') await addReminderAction(url, event)

  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const samePage = windows.find((client) => client.url === url.href)
  if (samePage) {
    await samePage.focus()
    return
  }
  // Opening the page separately preserves unsaved work in other Loomora tabs.
  await self.clients.openWindow(url.href)
}

/** Done and Snooze from the notification are applied by Today, once, for the same sign-in. */
async function addReminderAction(url: URL, event: NotificationEvent) {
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
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(openNotification(event))
})
