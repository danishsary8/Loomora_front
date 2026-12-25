import { useTranslation } from 'react-i18next'
import { Hills } from '@/components/ui/Hills'
import { Button, Card } from '@/components/ui'

/** S2: first action, two buttons with equal weight (D26). */
export interface TodayEmptyProps {
  hasSchedule: boolean
  onAddTodo: () => void
  onAddSchedule: () => void
}

export function TodayEmpty({ hasSchedule, onAddTodo, onAddSchedule }: TodayEmptyProps) {
  const { t } = useTranslation()
  return (
    <Card className="flex flex-col gap-4 overflow-hidden p-5">
      {!hasSchedule && (
        <div className="-mx-5 -mt-5 aspect-[3.4] bg-gradient-to-b from-category-study to-primary-soft">
          <Hills />
        </div>
      )}
      <div className="flex flex-col gap-1.5 text-center">
        <h2 className="text-lg font-semibold tracking-tight text-ink">{t('today.emptyTitle')}</h2>
        <p className="text-sm leading-relaxed text-muted">{t('today.emptyMessage')}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button size="lg" fullWidth onClick={onAddTodo}>
          {t('today.addTodo')}
        </Button>
        <Button size="lg" variant="secondary" fullWidth onClick={onAddSchedule}>
          {t('today.addToSchedule')}
        </Button>
      </div>
    </Card>
  )
}
