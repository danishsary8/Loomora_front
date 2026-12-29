import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { healthApi, useServiceStatus, useSession } from '@/lib/api'
import { useOnlineStatus } from '@/lib/useOnlineStatus'
import { Button } from '@/components/ui'

const FIRST_CHECK_MS = 3_000
const POLL_MS = 15_000
const PROBE_TIMEOUT_MS = 10_000

/**
 * Account mode only: shown after a request failed with a network error or a 5xx while online.
 * While offline, OfflineBanner owns the connectivity notice and polling pauses until reconnect.
 * A short first check and periodic readiness probes reload the screens once the API recovers.
 * Guests never call the API, so they never see it.
 */
export function ServiceDownBanner() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const signedIn = useSession((s) => s.token !== null)
  const generation = useSession((s) => s.generation)
  const checking = useRef(false)
  const down = useServiceStatus((s) => s.down)
  const online = useOnlineStatus()
  const visible = signedIn && down && online
  const wasOffline = useRef(!online)

  const check = useCallback(async () => {
    if (checking.current) return
    checking.current = true
    const startedIn = useSession.getState().generation
    try {
      await healthApi.check(AbortSignal.timeout(PROBE_TIMEOUT_MS))
      if (useSession.getState().generation !== startedIn) return
      // Clear the banner before refetching so a subsequent data failure can reopen it.
      useServiceStatus.getState().markUp()
      await queryClient.invalidateQueries()
    } catch {
      // Keep the existing banner until a readiness probe succeeds.
    } finally {
      checking.current = false
    }
  }, [queryClient])

  useEffect(() => {
    if (!online) {
      wasOffline.current = true
      return
    }
    if (wasOffline.current && visible) {
      wasOffline.current = false
      void check()
    } else {
      wasOffline.current = false
    }
  }, [online, visible, check])

  useEffect(() => {
    if (!visible) return
    const first = window.setTimeout(() => void check(), FIRST_CHECK_MS)
    const periodic = window.setInterval(() => void check(), POLL_MS)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(periodic)
    }
  }, [visible, generation, check])

  return (
    <div role="status" aria-live="polite">
      {visible && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-b border-warning/20 bg-warning-surface px-4 py-2 text-sm font-semibold text-warning">
          <p>{t('serviceDown.banner')}</p>
          <Button variant="secondary" onClick={() => void check()}>
            {t('serviceDown.retry')}
          </Button>
        </div>
      )}
    </div>
  )
}
