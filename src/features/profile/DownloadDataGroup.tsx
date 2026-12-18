import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { DownloadIcon } from '@/components/ui/icons'
import { accountDataApi, ApiError, useSession } from '@/lib/api'
import { cn } from '@/lib/cn'
import { toLocalDate } from '@/lib/date'
import { readGuestPlan, useGuestStorage, type GuestStorage } from '@/lib/storage'
import { buildGuestExport, downloadJson, exportFileName } from './dataExport'
import { SettingsGroup, SettingsRow } from './SettingsList'

/**
 * Builds the file (from this device for a guest, from `GET /me/export` for an account) and
 * downloads it. Resolves to `false` when the session changed meanwhile, so another account's
 * file is never saved.
 */
async function downloadMyData(guest: GuestStorage): Promise<boolean> {
  const { generation, token, user } = useSession.getState()
  const now = new Date()
  const file =
    token === null
      ? buildGuestExport(await readGuestPlan(guest), now)
      : await accountDataApi.exportData()
  if (useSession.getState().generation !== generation) return false
  downloadJson(file, exportFileName(toLocalDate(now, user?.timezone)))
  return true
}

function failureKey(error: unknown) {
  if (error instanceof ApiError && error.isRateLimited) return 'profile.downloadDataRateLimited'
  if (error instanceof ApiError && error.isNetwork) return 'profile.downloadDataOffline'
  return 'profile.downloadDataFailed'
}

/** "Your data" settings group: one row that downloads everything as a JSON file. */
export function DownloadDataGroup() {
  const { t } = useTranslation()
  const guest = useGuestStorage()
  const isGuest = useSession((s) => s.token === null)
  const download = useMutation({
    mutationFn: () => downloadMyData(guest),
    // A guest's file comes from this device, so it works offline too.
    networkMode: 'always',
  })

  const status = download.isError
    ? t(failureKey(download.error))
    : download.data === true
      ? t('profile.downloadDataDone')
      : ''

  return (
    <div className="flex flex-col">
      <SettingsGroup title={t('profile.dataTitle')}>
        <SettingsRow
          Icon={DownloadIcon}
          label={t(download.isPending ? 'profile.downloadDataPending' : 'profile.downloadData')}
          description={t(isGuest ? 'profile.downloadDataHintGuest' : 'profile.downloadDataHint')}
          disabled={download.isPending}
          aria-busy={download.isPending}
          trailing={null}
          onClick={() => download.mutate()}
        />
      </SettingsGroup>
      <p
        role="status"
        className={cn(
          'px-1 text-sm',
          status && 'pt-2',
          download.isError ? 'text-danger' : 'text-muted',
        )}
      >
        {status}
      </p>
    </div>
  )
}
