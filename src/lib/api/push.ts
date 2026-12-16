import type { FocusAlarmUpdate } from '@/features/focus/focusAlarmSync'
import type { ApiClient } from './client'

interface BrowserSubscription {
  endpoint: string
  keys: { p256dh: string; auth: string }
  content_encoding: 'aes128gcm' | 'aesgcm'
}

export function createPushApi({ request }: ApiClient) {
  return {
    publicKey: () =>
      request<{ data: { key: string } }>('GET', '/push/public-key', {
        optionalCapability: true,
      }).then(({ data }) => data.key),
    register: (body: BrowserSubscription) =>
      request<undefined>('POST', '/push/subscriptions', {
        body,
        expectedStatus: 204,
        optionalCapability: true,
      }),
    remove: (endpoint: string) =>
      request<undefined>('DELETE', '/push/subscriptions', {
        body: { endpoint },
        expectedStatus: 204,
        optionalCapability: true,
      }),
    setFocusAlarm: (body: FocusAlarmUpdate) =>
      request<undefined>('PUT', '/focus-alarm', {
        body,
        expectedStatus: 204,
        optionalCapability: true,
      }),
  }
}
