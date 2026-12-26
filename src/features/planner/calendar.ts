import { formatInstantTime } from '@/lib/time/time'
import { toLocalDate } from '@/lib/date'
import { clock, minute, type Slot, type Interval } from './plan'

type Google = {
  accounts: {
    oauth2: {
      initTokenClient: (options: {
        client_id: string
        scope: string
        callback: (answer: { access_token?: string }) => void
        error_callback: () => void
      }) => { requestAccessToken: () => void }
    }
  }
}
const google = () => (window as Window & { google?: Google }).google
export function loadIdentity() {
  if (google()) return Promise.resolve()
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error('Identity unavailable'))
    }
    document.head.append(script)
  })
}
export function authorize(clientId: string) {
  return new Promise<string>((resolve, reject) => {
    const fail = () => reject(new Error('Authorization unavailable'))
    const api = google()
    if (!api) return fail()
    api.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/calendar.events.owned',
        callback: (r) => (r.access_token ? resolve(r.access_token) : fail()),
        error_callback: fail,
      })
      .requestAccessToken()
  })
}
type Point = { date?: string; dateTime?: string }
type EventData = {
  id: string
  start: Point
  end: Point
  transparency?: string
  status?: string
  extendedProperties?: { private?: { loomora?: string } }
}
function position(point: Point, day: string, zone: string, end = false) {
  const time = new Date(point.dateTime ?? 0)
  const date = point.date ?? toLocalDate(time, zone)
  if (date !== day) return date < day ? 0 : 1440
  return point.date
    ? 0
    : minute(formatInstantTime(time, '24h', 'en-GB', zone)) +
        (end && time.getTime() % 60000 !== 0 ? 1 : 0)
}
export function calendarBlocks(
  events: EventData[],
  day: string,
  zone: string,
  keys: Set<string>,
): Interval[] {
  return events
    .filter(
      (e) =>
        e.status !== 'cancelled' &&
        e.transparency !== 'transparent' &&
        !keys.has(e.extendedProperties?.private?.loomora ?? ''),
    )
    .map((e) => ({ start: position(e.start, day, zone), end: position(e.end, day, zone, true) }))
    .filter((b) => b.start < b.end)
}
export function primary(token: string, signal: AbortSignal) {
  const url = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  async function request(path: string, method = 'GET', body?: object) {
    const response = await fetch(url + path, {
      method,
      signal,
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error('Calendar request failed')
    return response.json()
  }
  return {
    async list(day: string) {
      const epoch = Date.parse(day)
      const query = new URLSearchParams({
        singleEvents: 'true',
        timeMin: new Date(epoch - 86400000).toISOString(),
        timeMax: new Date(epoch + 172800000).toISOString(),
        fields: 'nextPageToken,items(id,start,end,status,transparency,extendedProperties/private)',
      })
      const entries: EventData[] = []
      const seen = new Set<string>()
      for (;;) {
        const page = await request('?' + query)
        entries.push(...(page.items ?? []))
        if (!page.nextPageToken) return entries
        if (seen.has(page.nextPageToken)) throw new Error('Calendar pagination did not advance')
        seen.add(page.nextPageToken)
        query.set('pageToken', page.nextPageToken)
      }
    },
    async publish(slot: Slot, title: string, day: string, zone: string, existing?: string) {
      const point = (n: number) => ({ dateTime: day + 'T' + clock(n) + ':00', timeZone: zone })
      await request(
        existing ? '/' + encodeURIComponent(existing) : '',
        existing ? 'PATCH' : 'POST',
        {
          summary: title,
          start: point(slot.start),
          end: point(slot.end),
          extendedProperties: { private: { loomora: day + '/' + slot.id } },
        },
      )
    },
  }
}
