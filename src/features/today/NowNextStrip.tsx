import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Hills } from '@/components/ui/Hills'
import { ArrowRightIcon, FocusIcon } from '@/components/ui/icons'
import { focusLinkPath } from '@/features/focus/focusLink'
import type { Occurrence } from '@/features/schedule'
import { useClockDisplay } from '@/lib/time/useTimePreferences'
import { colors } from '@/styles/tokens'

export interface NowNextStripProps {
  now: Occurrence | null
  next: Occurrence | null
  onOpen: () => void
}

export function NowNextStrip({ now, next, onOpen }: NowNextStripProps) {
  const { t } = useTranslation()
  const { wall } = useClockDisplay()
  const range = (item: Occurrence) =>
    t('nowNext.range', {
      start: wall(item.start_time),
      end: wall(item.end_time),
    })

  return (
    <section className="relative isolate overflow-hidden rounded-lg bg-primary text-white shadow-soft-sm">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-left focus-visible:outline-offset-[-4px]"
      >
        <span className="relative block overflow-hidden px-5 py-4">
          <Hills
            variant="forest"
            ground={colors.primaryPressed}
            className="absolute bottom-0 right-0 -z-10 h-auto w-full max-w-xs"
          />
          <span className="absolute inset-0 -z-10 bg-gradient-to-r from-primary via-primary/85 to-transparent" />
          <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
            <span className="size-2 rounded-full bg-accent" />
            {t('nowNext.now')}
          </span>
          <span className="mt-1 block w-fit max-w-full rounded-md bg-primary/85 pr-1 text-xl font-bold tracking-tight [overflow-wrap:anywhere]">
            {now?.title ?? t('nowNext.free')}
          </span>
          {now && (
            <span className="mt-1 block w-fit rounded-md bg-primary/85 pr-1 text-sm tabular-nums">
              {range(now)}
            </span>
          )}
        </span>
        <span className="flex min-h-touch items-center gap-3 bg-primary-pressed px-5 py-3 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wider text-category-health">
            {t('nowNext.next')}
          </span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {next ? (
              <>
                <span className="font-semibold">{next.title}</span>{' '}
                <span className="text-xs tabular-nums">{range(next)}</span>
              </>
            ) : (
              t('nowNext.nothingMore')
            )}
          </span>
          <ArrowRightIcon className="size-4 shrink-0" />
        </span>
        <span className="sr-only">{t('nowNext.openDay')}</span>
      </button>
      {now && (
        <Link
          to={focusLinkPath('schedule', now.schedule_item_id)}
          className="relative mx-5 mb-4 mt-3 inline-flex min-h-touch items-center gap-2 rounded-full bg-paper px-4 text-sm font-semibold text-primary"
        >
          <FocusIcon className="size-5" />
          {t('focus.focusOnThis')}
        </Link>
      )}
    </section>
  )
}
