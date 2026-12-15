import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { buttonClasses, iconActionClass } from '@/components/ui'
import { CloseIcon } from '@/components/ui/icons'
import { useSession } from '@/lib/api'
import type { LocalDate } from '@/features/todos/types'
import { useSavePlanIntent } from './savePlanIntent'

const KEY = 'loomora.guestBannerDismissedOn'

function readDismissedOn(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function writeDismissedOn(date: LocalDate) {
  try {
    localStorage.setItem(KEY, date)
  } catch {
    // Storage blocked: the banner shows again on the next visit.
  }
}

/** Reminds guests that their plan lives only on this device; closing it hides it for the day. */
export function GuestSaveBanner({ today }: { today: LocalDate }) {
  const { t } = useTranslation()
  const isGuest = useSession((state) => state.token === null)
  const [dismissedOn, setDismissedOn] = useState(readDismissedOn)
  const savePlan = useSavePlanIntent((state) => state.request)
  if (!isGuest || dismissedOn === today) return null

  function dismiss() {
    writeDismissedOn(today)
    setDismissedOn(today)
  }

  return (
    <section
      aria-labelledby="guest-save-title"
      className="flex flex-col gap-3 rounded-lg border-hairline border-accent/35 bg-warning-surface p-4 text-ink shadow-soft-sm"
    >
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h2 id="guest-save-title" className="text-base font-bold leading-tight">
            {t('guestBanner.title')}
          </h2>
          <p className="text-sm text-muted">{t('guestBanner.body')}</p>
        </div>
        <button
          type="button"
          className={`${iconActionClass} -mr-2 -mt-2`}
          aria-label={t('guestBanner.dismiss')}
          onClick={dismiss}
        >
          <CloseIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 min-[340px]:grid-cols-2">
        {/* The banner promises to keep the plan, so signing up from here moves it (docs/04 Flow 3). */}
        <Link to="/sign-up" onClick={savePlan} className={buttonClasses({ as: 'link' })}>
          {t('guestBanner.signUp')}
        </Link>
        <Link to="/sign-in" className={buttonClasses({ variant: 'secondary', as: 'link' })}>
          {t('guestBanner.signIn')}
        </Link>
      </div>
    </section>
  )
}
