export interface PushAccount {
  accountId: string
  expiresAt: string
}

export interface PushDevice extends PushAccount {
  endpoint: string
}

export type PushAction = 'done' | 'snooze'

interface PendingPushAction {
  nonce: string
  accountId: string
  todoId: string
  action: PushAction
  expiresAt: number
}

const CACHE_NAME = 'loomora-push'
const DEVICE_PATH = '/.loomora/push-device'
const ACTION_PATH = '/.loomora/push-action'

function key(path: string) {
  return new URL(path, globalThis.location.origin)
}

function jsonResponse(value: PushDevice | PendingPushAction) {
  return new Response(JSON.stringify(value), {
    headers: { 'Content-Type': 'application/json' },
  })
}

/** The shared cache contains device opt-in and click intent, never sign-in credentials. */
export async function getPushDevice(): Promise<PushDevice | undefined> {
  const entry = await caches.match(key(DEVICE_PATH), { cacheName: CACHE_NAME })
  if (!entry) return undefined
  const device = (await entry.json()) as PushDevice
  return Date.parse(device.expiresAt) > Date.now() ? device : undefined
}

export async function putPushDevice(device: PushDevice): Promise<void> {
  const cache = await caches.open(CACHE_NAME)
  await cache.put(key(DEVICE_PATH), jsonResponse(device))
}

export async function removePushDevice(): Promise<void> {
  await caches.delete(CACHE_NAME)
}

export async function recordPushAction(
  accountId: string,
  todoId: string,
  action: PushAction,
): Promise<string> {
  const nonce = crypto.randomUUID()
  const pending: PendingPushAction = {
    nonce,
    accountId,
    todoId,
    action,
    expiresAt: Date.now() + 5 * 60 * 1000,
  }
  const cache = await caches.open(CACHE_NAME)
  await cache.put(key(`${ACTION_PATH}/${nonce}`), jsonResponse(pending))
  return nonce
}

export async function takePushAction(
  nonce: string,
  accountId: string,
  todoId: string,
  action: PushAction,
): Promise<boolean> {
  if (typeof caches === 'undefined' || !(await caches.has(CACHE_NAME))) return false
  const cache = await caches.open(CACHE_NAME)
  const request = key(`${ACTION_PATH}/${nonce}`)
  const entry = await cache.match(request)
  if (!entry) return false
  const pending = (await entry.json()) as PendingPushAction
  if (
    pending.nonce !== nonce ||
    pending.accountId !== accountId ||
    pending.todoId !== todoId ||
    pending.action !== action ||
    pending.expiresAt <= Date.now()
  ) {
    return false
  }
  return cache.delete(request)
}
