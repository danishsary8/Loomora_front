import { SearchIcon } from '@/components/ui/icons'
import { lazyWithPreload } from '@/lib/lazyWithPreload'
import { Suspense, useState, useEffect, useId } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'
import { pressSmAny } from '@/components/ui'
import { NotesIcon, ProfileIcon } from '@/components/ui/icons'
import { AskLoomora } from '@/features/assistant/AskLoomora'
import { useSession } from '@/lib/api'
import { cn } from '@/lib/cn'
import { Wordmark } from './Wordmark'

/** App name (phones only; the sidebar shows it on wide screens), Ask Loomora, notes shortcut, and profile avatar. */
const Commands = lazyWithPreload(() => import('./Commands'))
export function TopBar() {
  const { t } = useTranslation()
  const initial = useSession((s) => s.user?.name.trim().charAt(0).toLocaleUpperCase() ?? '')
  const isGuest = useSession((s) => s.token === null)
  const [open, setOpen] = useState(false)
  const generation = useSession((s) => s.generation)
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'k' &&
        !document.querySelector('[role="dialog"],dialog[open]')
      ) {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  const guestHintId = useId()
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 pb-2 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1rem,env(safe-area-inset-top))] [@container(min-width:48rem)]:px-6 [@container(min-width:48rem)]:pt-5">
      <Wordmark className="min-w-0 text-[min(1.5rem,10vw)] [overflow-wrap:anywhere] [@container(min-width:48rem)]:hidden" />
      <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
        <button
          aria-label={t('commands.title')}
          aria-keyshortcuts="Control+k Meta+k"
          onClick={() => setOpen(true)}
          className="grid size-11 place-items-center rounded-full border border-border-control bg-paper text-ink hover:bg-subtle"
        >
          <SearchIcon className="size-5" />
        </button>
        {open && (
          <Suspense fallback={null}>
            <Commands key={generation} close={() => setOpen(false)} />
          </Suspense>
        )}
        <AskLoomora variant="button" />
        <NavLink
          to="/notes"
          aria-label={t('nav.notes')}
          className={({ isActive }) =>
            cn(
              'grid size-11 shrink-0 place-items-center rounded-full border-control',
              isActive
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-border-control bg-paper text-ink hover:bg-subtle',
              pressSmAny,
            )
          }
        >
          <NotesIcon className="size-5" />
        </NavLink>
        <NavLink
          to="/profile"
          aria-label={t('nav.profile')}
          aria-describedby={isGuest ? guestHintId : undefined}
          className={({ isActive }) =>
            cn(
              'relative grid size-11 shrink-0 place-items-center rounded-full border-control',
              isActive
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-border-control bg-paper text-ink hover:bg-subtle',
              pressSmAny,
            )
          }
        >
          {isGuest && (
            <>
              <span
                aria-hidden="true"
                className="absolute right-0 top-0 size-3 rounded-full border-2 border-paper bg-accent"
              />
              <span id={guestHintId} className="sr-only">
                {t('nav.profileGuest')}
              </span>
            </>
          )}
          {initial ? (
            <span aria-hidden="true" className="text-base font-bold">
              {initial}
            </span>
          ) : (
            <ProfileIcon className="size-5" />
          )}
        </NavLink>
      </div>
    </header>
  )
}
