import { create } from 'zustand'

/** Chrome / Edge / Android event (not in lib.dom yet). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface InstallState {
  /** The saved browser prompt, when the browser offers one. */
  deferred: BeforeInstallPromptEvent | null
  /** Already running as an installed app. */
  installed: boolean
}

function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia?.('(display-mode: standalone)').matches === true
}

/** iPhone / iPad Safari, where installing is only possible from the Share menu. */
export function isIosDevice(
  userAgent = navigator.userAgent,
  touchPoints = navigator.maxTouchPoints,
): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)
}

export const useInstallState = create<InstallState>(() => ({ deferred: null, installed: false }))

/** Call once at startup: the browser fires its install event early, before React renders. */
export function listenForInstallPrompt(): void {
  useInstallState.setState({ installed: isStandalone() })
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    useInstallState.setState({ deferred: event as BeforeInstallPromptEvent })
  })
  window.addEventListener('appinstalled', () => {
    useInstallState.setState({ deferred: null, installed: true })
  })
}

/** Shows the browser's own install dialog. A prompt can be used only once. */
export async function promptInstall(): Promise<void> {
  const { deferred } = useInstallState.getState()
  if (!deferred) return
  useInstallState.setState({ deferred: null })
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  if (outcome === 'accepted') useInstallState.setState({ installed: true })
}
