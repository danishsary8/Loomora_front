import { useEffect } from 'react'
import { healthApi } from './index'

let started = false

/**
 * The API is hosted on a free plan that sleeps when idle, and waking it can take up to a
 * minute. Ask `GET /health` as soon as someone who will need the API opens the app, so it
 * wakes while they read the screen instead of when they first save. Once per page load.
 */
export function useWarmUpApi(needsApi: boolean) {
  useEffect(() => {
    if (!needsApi || started || !navigator.onLine) return
    started = true
    // A failure is already handled by the client (it marks the service down).
    healthApi.check().catch(() => undefined)
  }, [needsApi])
}

/** Test helper: forget that the warm-up already ran. */
export function resetWarmUpForTests() {
  started = false
}
