import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, FocusIcon } from '@/components/ui/icons'
import { focusLinkPath } from '@/features/focus/focusLink'
import type { Occurrence } from '@/features/schedule'
import { useClockDisplay } from '@/lib/time/useTimePreferences'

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

  const featured = now ?? next

  return (
    <section className="grid overflow-hidden rounded-lg bg-[#102e27] text-white [@container(min-width:20rem)]:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] [@container(min-width:48rem)]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="relative min-w-0 sm:py-3">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-left focus-visible:outline-offset-[-4px]"
        >
          <span className="relative block overflow-hidden px-4 py-4 sm:px-6">
            <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
              <span className="size-2 rounded-full bg-accent" />
              {now || !next ? t('nowNext.now') : t('nowNext.upNext')}
            </span>
            <span className="mt-1 block w-fit max-w-full font-serif text-xl sm:text-3xl font-bold tracking-tight [overflow-wrap:anywhere]">
              {featured?.title ?? t('nowNext.free')}
            </span>
            {featured && (
              <span className="mt-1 block w-fit text-sm tabular-nums">{range(featured)}</span>
            )}
          </span>
          {(now || !next) && (
            <span className="sr-only [contain:strict]">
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
          )}
          <span className="sr-only">{t('nowNext.openDay')}</span>
        </button>
        {featured && (
          <Link
            to={focusLinkPath('schedule', featured.schedule_item_id)}
            className="relative mx-4 mb-4 sm:mx-6 inline-flex max-w-[calc(100%-2rem)] min-h-touch items-center gap-2 rounded-md bg-[#e1efb4] px-4 text-sm font-semibold text-[#102e27]"
          >
            <FocusIcon className="size-5 shrink-0" />
            {now ? t('focus.focusOnThis') : t('nowNext.startFocus')}
          </Link>
        )}
      </div>
      <div aria-hidden="true" className="bg-[url(/assets/today-coast.webp)] bg-cover bg-right" />
    </section>
  )
}
