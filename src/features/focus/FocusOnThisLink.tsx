import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { buttonClasses } from '@/components/ui'
import { FocusIcon } from '@/components/ui/icons'
import { focusLinkPath } from './focusLink'

/** Opens Focus with this to-do or schedule block already linked. */
export function FocusOnThisLink({ kind, id }: { kind: 'todo' | 'schedule'; id: string }) {
  const { t } = useTranslation()
  return (
    <Link
      to={focusLinkPath(kind, id)}
      className={buttonClasses({ as: 'link', variant: 'secondary', fullWidth: true })}
    >
      <FocusIcon className="h-icon-md w-icon-md" />
      {t('focus.focusOnThis')}
    </Link>
  )
}
