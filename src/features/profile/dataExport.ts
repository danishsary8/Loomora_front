import type { DataExport } from '@/lib/api'
import { guestExportLists, type GuestPlan } from '@/lib/storage'

/** A guest's "Download my data" file, in the same shape as the account file of `GET /me/export`. */
export function buildGuestExport(plan: GuestPlan, now: Date): DataExport {
  return {
    app: 'Loomora',
    format_version: 1,
    exported_at: now.toISOString(),
    account: null,
    ...guestExportLists(plan),
    feedback: [],
  }
}

export function exportFileName(localDate: string): string {
  return `loomora-data-${localDate}.json`
}

// Some browsers read the file after the click returns, so the link stays valid a little longer.
const REVOKE_DELAY_MS = 10_000

/** Saves `value` as a pretty-printed JSON file through the browser's download. */
export function downloadJson(value: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.hidden = true
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS)
}
