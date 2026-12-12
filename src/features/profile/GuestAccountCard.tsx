import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui'
import { Hills } from '@/components/ui/Hills'
import { CheckIcon } from '@/components/ui/icons'
import { colors } from '@/styles/tokens'

const BENEFITS = ['backup', 'devices', 'streak'] as const

/** Guest Profile: why an account helps, then Create account (keeps this plan) or Sign in. */
export function GuestAccountCard({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="relative overflow-hidden rounded-lg bg-primary text-white shadow-soft-md"
    >
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-20 opacity-70">
        <Hills variant="forest" ground={colors.primary} />
      </div>
      <div className="relative flex flex-col gap-4 p-5 pt-16">
        <div className="flex flex-col gap-1">
          <h2 id={id} className="font-heading text-xl font-bold tracking-tight">
            {t('profile.guestCard.title')}
          </h2>
          <p className="text-sm leading-relaxed text-white/85">{t('profile.guestCard.body')}</p>
        </div>
        <ul className="flex flex-col gap-2">
          {BENEFITS.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2.5 text-[0.9375rem]">
              <span
                aria-hidden="true"
                className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-category-health text-primary"
              >
                <CheckIcon className="size-3.5" />
              </span>
              {t(`profile.guestCard.benefits.${benefit}`)}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1.5">
          <Button variant="accent" size="lg" fullWidth onClick={onCreate}>
            {t('profile.guestCard.create')}
          </Button>
          <Link
            to="/sign-in"
            className="inline-flex min-h-touch items-center justify-center rounded-md px-3 text-sm font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white"
          >
            {t('profile.guestCard.signIn')}
          </Link>
        </div>
        <p className="text-xs leading-relaxed text-white/75">{t('profile.deviceWarning')}</p>
      </div>
    </section>
  )
}
