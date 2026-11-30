import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BellIcon } from '@/components/ui/icons'
import { IosInstallGuide } from '@/features/install/InstallApp'
import { isIosDevice, useInstallState } from '@/features/install/installPrompt'
import { SettingsRow } from '@/features/profile/SettingsList'
import { useSession } from '@/lib/api'
import {
  browserPushStatus,
  disableBrowserPush,
  enableBrowserPush,
  PushStepError,
  type PushStep,
} from './pushBrowser'
import type { PushAccount } from './pushState'

interface Props {
  account: PushAccount | null
  onCreateAccount: () => void
}

export function PushSettings({ account, onCreateAccount }: Props) {
  const { t } = useTranslation()
  const [status, setStatus] = useState<Awaited<ReturnType<typeof browserPushStatus>>>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<PushStep | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const installed = useInstallState((state) => state.installed)
  const needsInstall = isIosDevice() && !installed
  const accountId = account?.accountId
  const expiresAt = account?.expiresAt

  useEffect(() => {
    if (!accountId || !expiresAt || needsInstall) return
    let active = true
    const serviceWorker = navigator.serviceWorker
    const refresh = () => {
      void browserPushStatus({ accountId, expiresAt }).then(
        (next) => {
          if (active) setStatus(next)
        },
        () => {
          if (active) setStatus('unsupported')
        },
      )
    }
    refresh()
    window.addEventListener('focus', refresh)
    serviceWorker?.addEventListener('controllerchange', refresh)
    return () => {
      active = false
      window.removeEventListener('focus', refresh)
      serviceWorker?.removeEventListener('controllerchange', refresh)
    }
  }, [accountId, expiresAt, needsInstall])

  const label = t('pushNotifications.label')
  if (!account) {
    return (
      <SettingsRow
        Icon={BellIcon}
        label={label}
        description={t('pushNotifications.guest')}
        onClick={onCreateAccount}
      />
    )
  }
  if (needsInstall) {
    return (
      <>
        <SettingsRow
          Icon={BellIcon}
          label={label}
          description={t('pushNotifications.needsInstall')}
          onClick={() => setGuideOpen(true)}
        />
        <IosInstallGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
      </>
    )
  }

  const isOn = status === 'on'
  const isSwitch = isOn || status === 'off'

  async function toggle() {
    if (!account || busy || !isSwitch) return
    const { generation } = useSession.getState()
    const isCurrentSession = () => useSession.getState().generation === generation
    setBusy(true)
    setError(null)
    try {
      if (isOn) {
        await disableBrowserPush(isCurrentSession)
        if (isCurrentSession()) setStatus('off')
      } else {
        const next = await enableBrowserPush(account, isCurrentSession)
        if (isCurrentSession()) setStatus(next)
      }
    } catch (cause) {
      if (isCurrentSession()) {
        if (isOn) setStatus('off')
        setError(cause instanceof PushStepError ? cause.step : 'subscribe')
      }
    } finally {
      if (isCurrentSession()) setBusy(false)
    }
  }

  return (
    <>
      <SettingsRow
        Icon={BellIcon}
        label={label}
        description={t(`pushNotifications.${busy ? 'working' : status}`)}
        role={isSwitch ? 'switch' : undefined}
        aria-checked={isSwitch ? isOn : undefined}
        aria-busy={busy || status === 'loading'}
        disabled={!isSwitch || busy}
        onClick={() => void toggle()}
        trailing={
          isSwitch ? (
            <span
              aria-hidden="true"
              className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-control p-0.5 ${isOn ? 'justify-end bg-primary' : 'justify-start bg-subtle'}`}
            >
              <span className="size-4 rounded-full border border-control bg-paper" />
            </span>
          ) : null
        }
      />
      {isSwitch && (
        <li className="px-4 py-3 text-sm text-muted">
          {t('pushNotifications.sound')}
          {error && (
            <p role="alert" className="mt-1 text-danger">
              {t('pushNotifications.error')} {t(`pushNotifications.steps.${error}`)}
            </p>
          )}
        </li>
      )}
    </>
  )
}
