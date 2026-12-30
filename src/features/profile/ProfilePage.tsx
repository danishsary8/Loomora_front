import { PlanningPreferences } from './PlanningPreferences'
import { ThemePicker } from './ThemePicker'
import { LandscapePicker } from './LandscapePicker'
import { useContext, useEffect, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui'
import { ChatIcon, InsightsIcon, NotesIcon, TrashIcon } from '@/components/ui/icons'
import { SavePlanSheet } from '@/features/auth/SavePlanSheet'
import { useSavePlanIntent } from '@/features/auth/savePlanIntent'
import { useGuestPlan } from '@/features/auth/useGuestPlan'
import { authApi, useSession } from '@/lib/api'
import { isEmptyPlan } from '@/lib/storage'
import { toLocalDate } from '@/lib/date'
import { AccountCard } from './AccountCard'
import { DeleteAccountSheet } from './DeleteAccountSheet'
import { DownloadDataGroup } from './DownloadDataGroup'
import { FeedbackSheet } from './FeedbackSheet'
import { GuestPreferencesCard } from './GuestPreferencesCard'
import { BackLink } from '@/components/page'
import { GuestAccountCard } from './GuestAccountCard'
import { InstallApp } from '@/features/install/InstallApp'
import { PushSettings } from '@/features/reminders/PushSettings'
import { AskLoomora } from '@/features/assistant/AskLoomora'
import { FocusRuntimeContext } from '@/features/focus/focusRuntimeContext'
import { ProfileHero } from './ProfileHero'
import { SettingsGroup, SettingsRow } from './SettingsList'
import { StreakCard } from './StreakCard'

/** S9 Profile: hero avatar band, stat tiles, account/preferences, grouped links, feedback, data download, sign out. */
export function ProfilePage() {
  const { t } = useTranslation()
  const [openedAt] = useState(() => new Date())
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const navigate = useNavigate()
  const runtime = useContext(FocusRuntimeContext)
  const user = useSession((s) => s.user)
  const generation = useSession((s) => s.generation)
  const expiresAt = useSession((s) => s.expiresAt)
  const signOut = useSession((s) => s.signOut)
  const isGuest = useSession((s) => s.token === null)
  const requestSave = useSavePlanIntent((s) => s.request)
  const plan = useGuestPlan().data
  // After sign-in, a plan left on the device (a failed import) can be sent again from here.
  const leftOnDevice = !isGuest && plan !== undefined && !isEmptyPlan(plan)
  const guestCompletedTodos = isGuest
    ? (plan?.todos.filter((todo) => todo.done_at !== null).length ?? 0)
    : undefined
  const initial = user?.name?.trim().charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase()

  useEffect(() => {
    return useSession.subscribe((state) => {
      if (!state.user) setDeleteOpen(false)
      if (state.token !== null) setSaveOpen(false)
    })
  }, [])

  /** Revoke the token on the server (best effort), then forget it on this device. */
  async function leave() {
    if (signingOut) return
    setSigningOut(true)
    const startGeneration = useSession.getState().generation
    // Clear the Focus alarm while the token still works; a failure here never blocks sign-out.
    await runtime?.pauseForSignOut().catch(() => undefined)
    try {
      await authApi.logout()
    } catch {
      // Offline or already revoked: signing out on this device still has to work.
    }
    setSigningOut(false)
    const current = useSession.getState()
    if (current.generation === startGeneration) {
      signOut()
      navigate('/', { replace: true })
    } else if (current.token === null) {
      navigate('/', { replace: true })
    }
  }

  return (
    <div className="flex flex-col gap-5 pb-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-8">
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4 lg:col-span-2">
        <h1 className="font-serif text-[2.6rem] font-bold leading-none tracking-tight text-ink [overflow-wrap:anywhere] lg:text-5xl">
          {t('pages.profile.title')}
        </h1>
        <BackLink fallback="/today" label={t('nav.today')} />
      </header>
      <div className="flex min-w-0 flex-col gap-5">
        <ProfileHero
          headline={t('pages.profile.headline')}
          subtitle={t(isGuest ? 'profile.subtitleGuest' : 'profile.subtitle')}
          initial={initial}
        />

        {isGuest && <GuestAccountCard onCreate={() => setSaveOpen(true)} />}
        {leftOnDevice && (
          <DeviceDataNotice onSave={requestSave}>
            <p className="text-sm">{t('profile.savePlanLeft')}</p>
          </DeviceDataNotice>
        )}

        <StreakCard
          today={toLocalDate(openedAt, user?.timezone)}
          completedTodos={guestCompletedTodos}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <ThemePicker />
        <PlanningPreferences key={user?.id ?? 'guest'} owner={user?.id ?? 'guest'} />
        <LandscapePicker />
        {user && <AccountCard key={generation} user={user} />}
        {isGuest && <GuestPreferencesCard />}

        <SettingsGroup title={t('pushNotifications.group')}>
          <PushSettings
            key={generation}
            account={user && expiresAt ? { accountId: user.id, expiresAt } : null}
            onCreateAccount={() => setSaveOpen(true)}
          />
        </SettingsGroup>

        <SettingsGroup title={t('profile.supportTitle')}>
          <InstallApp variant="row" />
          <SettingsRow
            Icon={InsightsIcon}
            label={t('profile.myActivity')}
            onClick={() => navigate('/insights')}
          />
          <SettingsRow
            Icon={NotesIcon}
            label={t('profile.myNotes')}
            onClick={() => navigate('/notes')}
          />
          <AskLoomora variant="row" />
          <SettingsRow
            Icon={ChatIcon}
            label={t('profile.feedback')}
            description={t('profile.feedbackRowHint')}
            onClick={() => setFeedbackOpen(true)}
          />
        </SettingsGroup>

        <DownloadDataGroup key={`data-${generation}`} />

        {user && (
          <>
            <SettingsGroup title={t('profile.accountActionsTitle')}>
              <SettingsRow
                Icon={TrashIcon}
                label={t('profile.deleteAccount')}
                description={t('profile.deleteHint')}
                tone="danger"
                onClick={() => setDeleteOpen(true)}
              />
            </SettingsGroup>
            <div className="pt-1 text-center">
              <button
                type="button"
                disabled={signingOut}
                aria-busy={signingOut}
                onClick={() => void leave()}
                className="inline-flex min-h-touch items-center justify-center rounded-md px-5 text-sm font-semibold text-danger transition-colors duration-fast ease-elemental hover:bg-danger/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t('profile.signOut')}
              </button>
            </div>
          </>
        )}
      </div>
      {user && <DeleteAccountSheet open={deleteOpen} onClose={() => setDeleteOpen(false)} />}
      <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
      <SavePlanSheet open={saveOpen} onClose={() => setSaveOpen(false)} />
    </div>
  )
}

/** Guest data warning: the plan lives only on this device until it is saved to an account. */
function DeviceDataNotice({ onSave, children }: { onSave: () => void; children: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-3 rounded-lg border-hairline border-warning/30 bg-warning-surface p-4 text-ink shadow-soft-sm"
    >
      <h2 id={id} className="text-lg font-semibold tracking-tight">
        {t('profile.deviceTitle')}
      </h2>
      {children}
      <Button size="lg" fullWidth onClick={onSave}>
        {t('profile.savePlan')}
      </Button>
    </section>
  )
}
