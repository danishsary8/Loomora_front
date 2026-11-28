import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeftIcon } from '@/components/ui/icons'

/**
 * Phone back button for screens outside the bottom nav. An installed app has no browser
 * back button, so this goes back in history, or to `fallback` when the screen was opened directly.
 */
export function BackLink({ fallback, label }: { fallback: string; label: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { key } = useLocation()
  return (
    <button
      type="button"
      onClick={() => (key === 'default' ? navigate(fallback) : navigate(-1))}
      aria-label={t('common.backTo', { place: label })}
      className="-ml-2 inline-flex min-h-touch items-center gap-1.5 self-start rounded-md px-2 text-sm font-semibold text-primary transition-colors duration-fast ease-elemental hover:bg-primary-soft md:hidden"
    >
      <ArrowLeftIcon className="h-icon-sm w-icon-sm" />
      <span aria-hidden="true">{label}</span>
    </button>
  )
}
