import { m, useReducedMotion } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { progressDrawTransition } from '@/styles/motion'

export function TodayProgressCard({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const reduced = Boolean(reduceMotion)
  const ratio = total > 0 ? Math.min(done, total) / total : 0
  const percent = Math.round(ratio * 100)
  const label = t('progress.doneOfTotal', { done, total })
  const drawTransition = progressDrawTransition(reduced)

  return (
    <section
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={label}
      aria-label={label}
      className="flex min-w-0 items-center justify-end gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold">
        <span className="sr-only">{t('today.progressTitle')}</span>
        <span className="tabular-nums text-primary">{label}</span>
      </div>
      <div className="h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-border-subtle">
        <m.div
          className="h-full rounded-full bg-primary"
          initial={false}
          animate={{ width: `${percent}%` }}
          transition={drawTransition}
        />
      </div>
    </section>
  )
}
