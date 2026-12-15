import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Sheet } from '@/components/ui'
import { DownloadIcon, PlusIcon, ShareIcon } from '@/components/ui/icons'
import { SettingsRow } from '@/features/profile/SettingsList'
import { isIosDevice, promptInstall, useInstallState } from './installPrompt'

interface InstallAppProps {
  /** `button` on the landing page, `row` in a Profile settings list. */
  variant: 'button' | 'row'
}

/** "Install app": one tap opens the browser prompt; on iPhone it shows the Share-menu steps. */
export function InstallApp({ variant }: InstallAppProps) {
  const { t } = useTranslation()
  const canPrompt = useInstallState((state) => state.deferred !== null)
  const installed = useInstallState((state) => state.installed)
  const [guideOpen, setGuideOpen] = useState(false)
  const ios = isIosDevice()

  if (installed || (!canPrompt && !ios)) return null

  const install = () => (canPrompt ? void promptInstall() : setGuideOpen(true))
  const guide = <IosInstallGuide open={guideOpen} onClose={() => setGuideOpen(false)} />

  if (variant === 'row') {
    return (
      <>
        <SettingsRow
          Icon={DownloadIcon}
          label={t('install.action')}
          description={t('install.hint')}
          onClick={install}
        />
        {guide}
      </>
    )
  }
  return (
    <>
      <Button variant="ghost" fullWidth onClick={install}>
        <DownloadIcon className="h-icon-md w-icon-md" />
        {t('install.action')}
      </Button>
      {guide}
    </>
  )
}

export function IosInstallGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation()
  const steps = [
    { Icon: ShareIcon, text: t('install.iosStepShare') },
    { Icon: PlusIcon, text: t('install.iosStepAdd') },
  ]
  return (
    <Sheet open={open} onClose={onClose} title={t('install.iosTitle')}>
      <div className="flex flex-col gap-4 pb-2">
        <p className="text-sm text-muted">{t('install.iosLead')}</p>
        <ol className="flex flex-col gap-3">
          {steps.map(({ Icon, text }, index) => (
            <li
              key={text}
              className="flex items-center gap-3 rounded-lg border-hairline border-border-subtle bg-paper p-3.5"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-soft text-primary">
                <Icon className="h-icon-md w-icon-md" />
              </span>
              <span className="text-[0.9375rem] font-semibold text-ink">
                <span className="sr-only">{t('install.stepNumber', { number: index + 1 })} </span>
                {text}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </Sheet>
  )
}
