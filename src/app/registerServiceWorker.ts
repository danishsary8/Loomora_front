import { registerSW } from 'virtual:pwa-register'
import { usePwaUpdate } from './pwaUpdate'

let registered = false
let cleanupControllerListener: (() => void) | undefined
let cleanupUpdateChecks: (() => void) | undefined

const MIN_CHECK_GAP_MS = 60_000
const HOURLY_MS = 60 * 60_000

/**
 * Installed apps (iOS above all) rarely look for a new version on their own. Ask the
 * service worker to check when the app comes back into view or online, and every hour.
 */
export function watchForUpdates(getRegistration: () => ServiceWorkerRegistration | undefined) {
  let lastCheck = 0
  const check = () => {
    const registration = getRegistration()
    const now = Date.now()
    if (!registration || !navigator.onLine || now - lastCheck < MIN_CHECK_GAP_MS) return
    lastCheck = now
    // A failed check (offline, server down) simply waits for the next one.
    registration.update().catch(() => undefined)
  }
  const onVisible = () => {
    if (document.visibilityState === 'visible') check()
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', check)
  window.addEventListener('online', check)
  const timer = setInterval(check, HOURLY_MS)
  return () => {
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', check)
    window.removeEventListener('online', check)
    clearInterval(timer)
  }
}

/** Registers the PWA service worker with prompt-controlled updates (no silent auto-reloads). */
export function registerServiceWorker(): void {
  if (registered) return
  registered = true

  let registration: ServiceWorkerRegistration | undefined

  if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
    const swContainer = navigator.serviceWorker
    let hasController = Boolean(swContainer.controller)
    const onControllerChange = () => {
      // Ignore the initial clientsClaim() transition on first-ever visit unless user confirmed an update;
      // subsequent controllerchange events handle same-session updates even when Workbox._isUpdate was false.
      if (!hasController && !usePwaUpdate.getState().reloadAuthorized) {
        hasController = true
        return
      }
      hasController = true
      usePwaUpdate.getState().handleNeedReload()
    }
    swContainer.addEventListener('controllerchange', onControllerChange)
    cleanupControllerListener = () => {
      swContainer.removeEventListener('controllerchange', onControllerChange)
    }
  }

  const updateServiceWorker = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, swRegistration) {
      registration = swRegistration
    },
    onNeedRefresh() {
      usePwaUpdate.getState().notifyAvailable(registration?.waiting ?? null)
    },
    onNeedReload() {
      usePwaUpdate.getState().handleNeedReload()
    },
    onRegisterError() {
      usePwaUpdate.getState().handleRegisterError()
    },
  })

  cleanupUpdateChecks = watchForUpdates(() => registration)

  usePwaUpdate.getState().attachController({
    applyUpdate: () => updateServiceWorker(true),
    getRegistration: () => registration,
  })
}

export function resetServiceWorkerForTests(): void {
  cleanupControllerListener?.()
  cleanupControllerListener = undefined
  cleanupUpdateChecks?.()
  cleanupUpdateChecks = undefined
  registered = false
}
