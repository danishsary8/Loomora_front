import type { Page } from '@playwright/test'

/** How many to-dos are saved as done in the guest database. */
export function countDoneTodos(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('loomora-guest')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const read = open.result.transaction('todos').objectStore('todos').getAll()
          read.onerror = () => reject(read.error)
          read.onsuccess = () => {
            open.result.close()
            resolve((read.result as { done_at: string | null }[]).filter((t) => t.done_at).length)
          }
        }
      }),
  )
}
