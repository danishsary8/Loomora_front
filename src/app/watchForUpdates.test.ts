import { afterEach, describe, expect, it, vi } from 'vitest'
import { watchForUpdates } from './registerServiceWorker'

vi.mock('virtual:pwa-register', () => ({ registerSW: vi.fn() }))

describe('watchForUpdates', () => {
  let stop: (() => void) | undefined
  afterEach(() => {
    stop?.()
    vi.useRealTimers()
  })

  it('checks on focus, at most once a minute, and every hour', () => {
    vi.useFakeTimers()
    const update = vi.fn().mockResolvedValue(undefined)
    stop = watchForUpdates(() => ({ update }) as unknown as ServiceWorkerRegistration)

    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('focus'))
    expect(update).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(60 * 60_000)
    expect(update).toHaveBeenCalledTimes(2)
  })

  it('does nothing before the service worker registers', () => {
    stop = watchForUpdates(() => undefined)
    expect(() => window.dispatchEvent(new Event('focus'))).not.toThrow()
  })
})
