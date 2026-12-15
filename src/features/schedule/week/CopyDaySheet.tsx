import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useUnsavedDraft } from '@/app/pwaUpdate'
import { Button, Sheet, Toast } from '@/components/ui'
import { DayToggle } from '../DayToggle'
import type { ScheduleItem, Weekday } from '../types'
import { useCopyDay } from './useWeek'
import { orderedWeekdays } from '@/lib/time/time'
import { useTimePreferences } from '@/lib/time/useTimePreferences'

const COPIED_TOAST_MS = 4000

export interface CopiedDay {
  from: Weekday
  to: Weekday[]
}

export interface CopyDaySheetProps {
  /** The day to copy; `null` keeps the sheet closed. */
  from: Weekday | null
  items: readonly ScheduleItem[]
  onClose: () => void
  /** Called once the copy is saved, with the target days in week order. */
  onCopied: (copy: CopiedDay) => void
}

/** S8 Copy day: pick the days that get the same items as the source day. */
export function CopyDaySheet({ from, items, onClose, onCopied }: CopyDaySheetProps) {
  const { t } = useTranslation()
  return (
    <Sheet
      open={from !== null}
      onClose={onClose}
      title={from === null ? '' : t('copyDay.title', { day: t(`weekdays.long.${from}`) })}
    >
      {from !== null && (
        <CopyDayBody from={from} items={items} onClose={onClose} onCopied={onCopied} />
      )}
    </Sheet>
  )
}

// Own component so the picked days are dropped each time the sheet closes.
function CopyDayBody({
  from,
  items,
  onClose,
  onCopied,
}: Omit<CopyDaySheetProps, 'from'> & { from: Weekday }) {
  const { t } = useTranslation()
  const [targets, setTargets] = useState<Weekday[]>([])
  const copy = useCopyDay(items)
  const { values } = useTimePreferences()
  useUnsavedDraft('copy-day', targets.length > 0 || copy.isPending)

  const days = orderedWeekdays(values.week_starts_on).filter((day) => day !== from)

  function toggle(day: Weekday) {
    setTargets((current) =>
      current.includes(day) ? current.filter((d) => d !== day) : [...current, day],
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">{t('copyDay.hint')}</p>
      <div role="group" aria-label={t('copyDay.targets')} className="flex flex-wrap gap-2">
        {days.map((day) => (
          <DayToggle
            key={day}
            label={t(`weekdays.long.${day}`)}
            text={t(`weekdays.short.${day}`)}
            selected={targets.includes(day)}
            onClick={() => toggle(day)}
          />
        ))}
      </div>
      {copy.isError && (
        <p role="alert" className="font-semibold text-danger">
          {t('copyDay.error')}
        </p>
      )}
      <Button
        size="lg"
        fullWidth
        disabled={targets.length === 0 || copy.isPending}
        onClick={() => {
          const to = days.filter((day) => targets.includes(day))
          copy.mutate(
            { from, to },
            {
              onSuccess: () => {
                onCopied({ from, to })
                onClose()
              },
            },
          )
        }}
      >
        {t(copy.isPending ? 'copyDay.copying' : 'copyDay.submit')}
      </Button>
    </div>
  )
}

/** Confirms a finished copy for a few seconds, so the closed sheet does not leave the user guessing. */
export function CopiedDayToast({ copy, onDone }: { copy: CopiedDay | null; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  useEffect(() => {
    if (!copy) return
    const timer = setTimeout(onDone, COPIED_TOAST_MS)
    return () => clearTimeout(timer)
  }, [copy, onDone])

  const days = (list: Weekday[]) =>
    new Intl.ListFormat(i18n.language, { type: 'conjunction' }).format(
      list.map((day) => t(`weekdays.long.${day}`)),
    )
  return (
    <Toast
      message={
        copy
          ? t('copyDay.done', { from: t(`weekdays.long.${copy.from}`), to: days(copy.to) })
          : null
      }
    />
  )
}
