import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { ProfileIcon } from '@/components/ui/icons'
import { useSession } from '@/lib/api'
import { useSavePlanIntent } from './savePlanIntent'

const LINK =
  'inline-flex min-h-touch items-center rounded-sm font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary'

/**
 * A quiet reminder for guests where they add to their plan: it lives only on this device.
 * "Create a free account" uses the Save-your-plan flow, so this plan moves to the new account.
 * Renders nothing for signed-in users.
 */
export function GuestSaveNote() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isGuest = useSession((s) => s.token === null)
  const requestSave = useSavePlanIntent((s) => s.request)
  if (!isGuest) return null

  function createAccount() {
    requestSave()
    navigate('/sign-up')
  }

  return (
    <div className="flex items-start gap-3 rounded-md border-hairline border-border-subtle bg-subtle px-3.5 py-2.5">
      <span
        aria-hidden="true"
        className="mt-1.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"
      >
        <ProfileIcon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-col text-sm leading-snug">
        <p className="pt-2 text-ink">{t('guestSaveNote.text')}</p>
        <p className="flex flex-wrap items-center gap-x-3">
          <button type="button" onClick={createAccount} className={LINK}>
            {t('guestSaveNote.create')}
          </button>
          <Link to="/sign-in" className={LINK}>
            {t('guestSaveNote.signIn')}
          </Link>
        </p>
      </div>
    </div>
  )
}
