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
          ? 'bg-[#102e27] text-white sm:grid-cols-[1fr_1.15fr]'
          : 'border border-border-subtle bg-paper text-ink',
      )}
    >
      <div className="flex min-w-0 flex-col items-start gap-3 p-4 sm:p-6">
        <h2 className="font-serif text-2xl font-bold [overflow-wrap:anywhere]">
          {t('today.emptyTitle')}
        </h2>
        <p className="text-sm">{t('today.emptyMessage')}</p>
        <div className={cn('gap-2', showLandscape ? 'grid self-stretch' : 'flex flex-wrap')}>
          <Button size="lg" className="!bg-[#e1efb4] !text-[#102e27]" onClick={onAddTodo}>
            {t('today.addTodo')}
          </Button>
          <Button size="lg" variant="secondary" onClick={onAddSchedule}>
            {t('today.addToSchedule')}
          </Button>
        </div>
      </div>
      {showLandscape && (
        <div
          aria-hidden="true"
          className="min-h-20 bg-[url(/assets/today-coast.webp)] bg-cover bg-center sm:min-h-48"
        />
      )}
    </section>
  )
}
