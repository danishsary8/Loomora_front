import { useOnlineStatus } from '@/lib/useOnlineStatus'
import { calendarFile } from './ical'
import { ArrowUpRightIcon } from '@/components/ui/icons'
import { useEffect, useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'
import { authorize, calendarBlocks, loadIdentity, primary } from './calendar'
import { clock, valid, type Slot, type Interval } from './plan'

const client = import.meta.env.VITE_GOOGLE_CALENDAR_CLIENT_ID
export function CalendarSync({
  day,
  zone,
  slots,
  titles,
  onBusy,
}: {
  day: string
  zone: string
  slots: Slot[]
  titles: Map<string, string>
  onBusy: (events: Interval[]) => void
}) {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const [ready, setReady] = useState(false)
  const [working, setWorking] = useState(false)
  const [message, setMessage] = useState('')
  const controller = useRef<AbortController>()
  useEffect(() => () => controller.current?.abort(), [])
  function download() {
    try {
      const file = new Blob([calendarFile(day, zone, slots, titles)], {
        type: 'text/calendar;charset=utf-8',
      })
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = 'Loomora-' + day + '.ics'
      window.setTimeout(() => URL.revokeObjectURL(url), 30000)
      link.click()
      setMessage('')
    } catch {
      setMessage(t('personal.exportError'))
    }
  }
  async function sync(write: boolean) {
    if (!online || controller.current) return
    const abort = new AbortController()
    controller.current = abort
    setWorking(true)
    setMessage('')
    try {
      if (!ready) {
        await loadIdentity()
        setReady(true)
        return
      }
      const api = primary(await authorize(client), abort.signal)
      const events = await api.list(day)
      const marker = (s: Slot) => day + '/' + s.id
      const blocks = calendarBlocks(events, day, zone, new Set(slots.map(marker)))
      onBusy(blocks)
      if (!write || !valid(slots, blocks)) {
        setMessage(
          write ? t('plan.calendarConflict') : t('plan.imported', { count: blocks.length }),
        )
        return
      }
      for (const slot of slots) {
        const previous = events.find((e) => e.extendedProperties?.private?.loomora === marker(slot))
        await api.publish(slot, titles.get(slot.id) ?? '', day, zone, previous?.id)
      }
      setMessage(t('plan.synced'))
    } catch {
      setMessage(t('plan.syncError'))
    } finally {
      controller.current = undefined
      setWorking(false)
    }
  }
  return (
    <>
      <Button variant="secondary" disabled={!slots.length || working} onClick={download}>
        {t('personal.export')}
      </Button>
      <p role="status" className="text-sm">
        {message}
      </p>
      <details className="rounded-md border border-border-subtle p-3">
        <summary className="cursor-pointer py-3 font-semibold">{t('plan.google')}</summary>
        <div className="flex flex-col gap-2 text-sm">
          <p>{t(!online ? 'plan.calendarOffline' : client ? 'plan.syncHint' : 'plan.manual')}</p>
          {client ? (
            <>
              <Button
                variant="secondary"
                disabled={working || !online}
                onClick={() => void sync(false)}
              >
                {t(ready ? 'plan.refresh' : 'plan.connect')}
              </Button>
              {ready && (
                <Button
                  disabled={working || !online || !slots.length}
                  onClick={() => void sync(true)}
                >
                  {t('plan.publish')}
                </Button>
              )}
            </>
          ) : (
            (online ? slots : []).map((s) => {
              const date = (m: number) =>
                day.replaceAll('-', '') + 'T' + clock(m).replace(':', '') + '00'
              const query = new URLSearchParams({
                action: 'TEMPLATE',
                text: titles.get(s.id) ?? '',
                dates: date(s.start) + '/' + date(s.end),
                ctz: zone,
              })
              return (
                <a
                  className="flex min-h-touch items-center font-semibold text-primary underline"
                  key={s.id}
                  target="_blank"
                  rel="noreferrer"
                  href={'https://calendar.google.com/calendar/render?' + query}
                >
                  {titles.get(s.id)} <ArrowUpRightIcon className="size-4 shrink-0" aria-hidden />
                </a>
              )
            })
          )}
        </div>
      </details>
    </>
  )
}
