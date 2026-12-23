import type { QueryClient } from '@tanstack/react-query'
import { useSession } from '@/lib/api'
import { hasUnsavedEditableWork } from './pwaUpdate'

const AWAY_MS = 5 * 60_000

/**
 * Loads an account's data again when the app is reopened after a while, so changes made on
 * another device show without a manual reload. Never under open edits or a save in progress.
 */
export function refreshOnReturn(client: QueryClient): () => void {
  let hiddenAt: number | undefined

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }
    const away = hiddenAt === undefined ? 0 : Date.now() - hiddenAt
    hiddenAt = undefined
    if (away < AWAY_MS || useSession.getState().token === null) return
    if (client.isMutating() > 0 || hasUnsavedEditableWork()) return
    void client.invalidateQueries()
  }

  document.addEventListener('visibilitychange', onVisibilityChange)
  return () => document.removeEventListener('visibilitychange', onVisibilityChange)
}
