import { isGoogleDeletionCallbackPath } from '@/features/profile/googleDeletionCallback'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { registerServiceWorker } from '@/app/registerServiceWorker'
import { listenForInstallPrompt } from '@/features/install/installPrompt'
import { clearGoogleDeletionChallenge } from '@/features/profile/googleDeletion'
import { listenForPushSignOut } from '@/features/reminders/pushBrowser'
import '@/i18n'
import '@/styles/index.css'

import { applyTheme, readTheme } from '@/styles/theme'
applyTheme(readTheme())
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (document.documentElement.dataset.theme === 'system') applyTheme('system')
})
const root = document.getElementById('root')
if (!root) throw new Error('Root element #root not found')

const isDeletionCallback = isGoogleDeletionCallbackPath(window.location.pathname)
if (!isDeletionCallback) clearGoogleDeletionChallenge()

listenForInstallPrompt()
listenForPushSignOut()

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (!isDeletionCallback) {
  if (document.readyState === 'complete') {
    registerServiceWorker()
  } else {
    window.addEventListener('load', registerServiceWorker, { once: true })
  }
}
