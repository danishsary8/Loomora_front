import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui'

export function TodayEmpty({
  showLandscape,
  onAddTodo,
  onAddSchedule,
}: {
  showLandscape: boolean
  onAddTodo: () => void
  onAddSchedule: () => void
}) {
  const { t } = useTranslation()
  return (
    <section
      className={cn(
        'grid overflow-hidden rounded-lg',
        showLandscape
          ? 'today-coastal-hero text-white'
          : 'border border-border-subtle bg-paper text-ink',
      )}
    >
      <div
        className={cn(
          'flex min-w-0 flex-col items-start gap-3 p-4 sm:p-6',
          showLandscape && 'today-coastal-copy',
        )}
      >
        <h2
          className={cn(
            'font-serif text-2xl font-bold [overflow-wrap:anywhere]',
            showLandscape && 'today-coastal-heading',
          )}
        >
          {t(showLandscape ? 'today.emptyMessage' : 'today.emptyTitle')}
        </h2>
        {!showLandscape && <p className="text-sm">{t('today.emptyMessage')}</p>}
        <div
          className={cn(
            'gap-2',
            showLandscape ? 'today-coastal-actions grid self-stretch' : 'flex flex-wrap',
          )}
        >
          <Button
            size="lg"
            className={showLandscape ? 'today-coastal-primary' : '!bg-[#e1efb4] !text-[#102e27]'}
            onClick={onAddTodo}
          >
            {t('today.addTodo')}
          </Button>
          <Button
            size="lg"
            variant="secondary"
            className={showLandscape ? 'today-coastal-secondary' : undefined}
            onClick={onAddSchedule}
          >
            {t('today.addToSchedule')}
          </Button>
        </div>
      </div>
      {showLandscape && <div aria-hidden="true" className="today-coastal-image" />}
    </section>
  )
}
