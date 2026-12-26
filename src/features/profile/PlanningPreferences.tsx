import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui'
import { cutoffs, durations, pauses, readPreferences } from '../planner/preferences'
import { clock } from '../planner/plan'

export function PlanningPreferences({ owner }: { owner: string }) {
  const { t } = useTranslation()
  const { wall } = useClockDisplay()
  const key = 'loomora.preferences.' + owner
  const [values, setValues] = useState(() => readPreferences(key))
  const [failed, setFailed] = useState(false)
  return (
    <Card>
      <h2 className="text-lg font-semibold">{t('personal.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('personal.device')}</p>
      {(
        [
          ['duration', durations],
          ['pause', pauses],
          ['until', cutoffs],
        ] as const
      ).map(([name, choices]) => (
        <label
          key={name}
          className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle py-2 text-sm font-medium"
        >
          {t(`personal.${name}`)}
          <select
            className="min-h-touch rounded-sm border border-border-control bg-paper px-3"
            value={values[name]}
            onChange={(event) => {
              const next = { ...values, [name]: Number(event.target.value) }
              try {
                localStorage.setItem(key, JSON.stringify(next))
                setValues(next)
                setFailed(false)
              } catch {
                setFailed(true)
              }
            }}
          >
            {choices.map((n) => (
              <option key={n} value={n}>
                {name === 'until'
                  ? n === 24
                    ? t('personal.midnight')
                    : wall(clock(n * 60))
                  : t('plan.minutes', { count: n })}
              </option>
            ))}
          </select>
        </label>
      ))}
      {failed && <p role="alert">{t('personal.error')}</p>}
    </Card>
  )
}
