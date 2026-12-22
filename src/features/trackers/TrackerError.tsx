import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui'

interface TrackerErrorProps {
  message: string
  onRetry?: () => void
}

/** What went wrong inside a tracker card, with a way to load it again. */
export function TrackerError({ message, onRetry }: TrackerErrorProps) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-start gap-2">
      <p role="alert" className="text-sm font-semibold text-danger">
        {message}
      </p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  )
}
