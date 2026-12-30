import { useMemo } from 'react'
import { useSession } from '@/lib/api'
import { useNow } from '@/lib/useNow'

export function AppClock() {
  const now = useNow()
  const zone = useSession((state) => (state.token ? state.user?.timezone : undefined))
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }),
    [zone],
  )

  return (
    <time
      className="whitespace-nowrap text-sm font-medium tabular-nums text-muted"
      dateTime={now.toISOString()}
    >
      {formatter.format(now)}
    </time>
  )
}
