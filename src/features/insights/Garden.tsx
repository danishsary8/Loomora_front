import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Card } from '@/components/ui'
import { Hills } from '@/components/ui/Hills'
import type { StatsSummary } from '@/lib/api'
export function Garden({ summary }: { summary: StatsSummary }) {
  const { t } = useTranslation()
  const [selected, setSelected] = useState<number>()
  const day = selected === undefined ? undefined : summary.days[selected]
  const count = summary.totals.todos_done
  const minutes = Math.floor(summary.totals.focus_ms / 60000)
  const tip =
    !count && !minutes
      ? 'begin'
      : summary.totals.todos_due > count
        ? 'carry'
        : minutes < 25
          ? 'block'
          : 'repeat'
  return (
    <Card>
      <h2 className="mb-3 text-lg font-semibold">{t('garden.title')}</h2>
      <div className="relative isolate overflow-hidden rounded-md bg-primary-soft">
        <div className="absolute inset-0 -z-10">
          <Hills />
        </div>
        <div className="flex items-end overflow-x-auto pt-8">
          {summary.days.map((d, i) => {
            const growth = Math.min(5, d.todos_done + Math.ceil(d.focus_ms / 1500000))
            return (
              <button
                key={i}
                aria-pressed={selected === i}
                aria-label={t('garden.day', {
                  date: d.local_date,
                  count: d.todos_done,
                  minutes: Math.floor(d.focus_ms / 60000),
                })}
                onClick={() => setSelected(selected === i ? undefined : i)}
                className="flex min-h-touch min-w-[44px] flex-1 flex-col items-center rounded-sm py-1 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink aria-pressed:bg-primary-soft"
              >
                <svg
                  aria-hidden
                  width="40"
                  height={36 + growth * 10}
                  viewBox="0 0 40 80"
                  preserveAspectRatio="xMidYMax meet"
                >
                  <path
                    fill="#1D5039"
                    d="M18 78V56Q1 56 1 36Q15 36 18 47V22H22V54Q27 42 39 42Q39 62 22 64V78Z"
                  />
                  {growth > 0 && (
                    <g fill={growth > 2 ? '#E99A63' : '#FCFBF8'} stroke="#1D5039">
                      {[0, 72, 144, 216, 288].map((angle) => (
                        <ellipse
                          key={angle}
                          cx="20"
                          cy="10"
                          rx="6"
                          ry="9"
                          transform={'rotate(' + angle + ' 20 20)'}
                        />
                      ))}
                      <circle cx="20" cy="20" r="6" fill="#F7DA87" />
                    </g>
                  )}
                </svg>
                <span className="rounded-full bg-paper px-2 text-xs font-semibold">
                  {d.local_date.slice(-2)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <p className="mt-3 text-sm text-muted" role="status">
        {day
          ? t('garden.day', {
              date: day.local_date,
              count: day.todos_done,
              minutes: Math.floor(day.focus_ms / 60000),
            })
          : t('garden.hint')}
      </p>
      <p className="mt-3 border-t border-border-subtle pt-3 text-sm font-medium">
        {t(`garden.${tip}`)}
      </p>
    </Card>
  )
}
